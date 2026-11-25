import { NextResponse } from "next/server";

import { deleteOrphanImages } from "@/lib/image-store";
import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const headers = { "Cache-Control": "no-store" };

export async function POST(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const restored = await prisma.note.updateMany({
    where: { id, userId: user.id, deletedAt: { not: null } },
    data: { deletedAt: null },
  });

  if (restored.count === 0) {
    return NextResponse.json({ error: "Note not found in trash" }, { status: 404 });
  }

  const note = await prisma.note.findFirst({
    where: { id, userId: user.id },
  });

  if (!note) {
    return NextResponse.json({ error: "Note not found in trash" }, { status: 404 });
  }

  return NextResponse.json(serializeNote(note), { headers });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: { not: null } },
    select: { id: true },
  });

  if (!note) {
    return NextResponse.json({ error: "Note not found in trash" }, { status: 404 });
  }

  await prisma.note.delete({ where: { id: note.id } });
  await deleteOrphanImages(user.id);

  return NextResponse.json({ ok: true }, { headers });
}
