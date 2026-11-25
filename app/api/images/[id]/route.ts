import { NextResponse } from "next/server";

import { stripImageFromNotes } from "@/lib/image-store";
import { extractImageIds } from "@/lib/images-shared";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { getShareByToken } from "@/lib/share-links";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type ImageRow = {
  data: Uint8Array | Buffer;
  mimeType: string;
  size: number;
  name: string;
};

function serveImage(image: ImageRow, cacheControl: string) {
  const encodedName = encodeURIComponent(image.name);

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      "Content-Length": String(image.size),
      "Content-Disposition": `inline; filename="image"; filename*=UTF-8''${encodedName}`,
      "Cache-Control": cacheControl,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const token = new URL(request.url).searchParams.get("token");
  const share = token ? await getShareByToken(token) : null;

  let image: ImageRow | null = null;
  let viaShare = false;

  if (share) {
    const note = await prisma.note.findFirst({
      where: { id: share.noteId, userId: share.userId, deletedAt: null },
      select: { content: true },
    });

    if (note && extractImageIds(note.content).includes(id)) {
      image = await prisma.noteImage.findFirst({
        where: { id, userId: share.userId },
      });
      viaShare = Boolean(image);
    }
  }

  if (!image) {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    image = await prisma.noteImage.findFirst({
      where: { id, userId: user.id },
    });
  }

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  return serveImage(
    image,
    viaShare
      ? "private, no-store"
      : "private, max-age=31536000, immutable",
  );
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const image = await prisma.noteImage.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  await stripImageFromNotes(user.id, id);
  await prisma.noteImage.deleteMany({ where: { id, userId: user.id } });

  return NextResponse.json({ ok: true });
}
