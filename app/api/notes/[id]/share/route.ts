import { NextResponse } from "next/server";

import { noteShareHref } from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import {
  createShareToken,
  hashShareToken,
  shareExpiryDate,
} from "@/lib/share-links";
import { shareCreateSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true },
  });
  if (!note) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  const share = await prisma.noteShare.findFirst({
    where: { noteId: id, userId: user.id },
    select: { expiresAt: true },
  });
  const active = Boolean(
    share && (!share.expiresAt || share.expiresAt > new Date()),
  );

  return NextResponse.json({
    active,
    expiresAt: active ? (share?.expiresAt?.toISOString() ?? null) : null,
  });
}

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true },
  });

  if (!note) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = shareCreateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid share options", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const token = createShareToken();
  const tokenHash = hashShareToken(token);
  const expiresAt = shareExpiryDate(parsed.data.expiresIn);
  const share = await prisma.noteShare.upsert({
    where: { noteId: id },
    create: { noteId: id, userId: user.id, tokenHash, expiresAt },
    update: {
      userId: user.id,
      tokenHash,
      expiresAt,
      createdAt: new Date(),
    },
  });

  const origin = new URL(request.url).origin;
  const url = new URL(noteShareHref(id, token), origin).toString();

  return NextResponse.json({
    url,
    expiresAt: share.expiresAt?.toISOString() ?? null,
  });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  await prisma.noteShare.deleteMany({
    where: { noteId: id, userId: user.id },
  });

  return NextResponse.json({ ok: true });
}
