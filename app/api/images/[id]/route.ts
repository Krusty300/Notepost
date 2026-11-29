import { NextResponse } from "next/server";

import {
  isImageReferenced,
  stripImageFromNote,
  stripImageFromNotes,
} from "@/lib/image-store";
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

  if (share) {
    const note = await prisma.note.findFirst({
      where: { id: share.noteId, userId: share.userId, deletedAt: null },
      select: { content: true },
    });

    if (note && extractImageIds(note.content).includes(id)) {
      image = await prisma.noteImage.findFirst({
        where: { id, userId: share.userId },
      });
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

  // Images are mutable and deletable, so keep them out of long-lived caches.
  return serveImage(image, "private, no-store");
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = (await request.json().catch(() => null)) as {
    noteId?: unknown;
  } | null;
  // A note-scoped removal only unlinks the attachment from that note. The
  // library delete path (no noteId) still removes every reference first.
  const noteId = typeof body?.noteId === "string" ? body.noteId : null;

  const image = await prisma.noteImage.findFirst({
    where: { id, userId: user.id },
    select: { id: true },
  });

  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  if (noteId) {
    const noteFound = await stripImageFromNote(user.id, noteId, id);
    if (!noteFound) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }
  } else {
    await stripImageFromNotes(user.id, id);
  }

  // Keep the blob when another note, trashed note, or revision can still
  // restore a reference to it.
  if (await isImageReferenced(user.id, id)) {
    return NextResponse.json({ ok: true, deleted: false });
  }

  await prisma.noteImage.deleteMany({ where: { id, userId: user.id } });

  return NextResponse.json({ ok: true, deleted: true });
}
