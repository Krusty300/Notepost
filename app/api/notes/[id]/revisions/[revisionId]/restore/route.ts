import { NextResponse } from "next/server";

import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { createRevision } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string; revisionId: string }>;
};

export async function POST(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, revisionId } = await params;
  const [note, revision] = await Promise.all([
    prisma.note.findFirst({ where: { id, userId: user.id, deletedAt: null } }),
    prisma.noteRevision.findFirst({
      where: { id: revisionId, noteId: id, userId: user.id },
    }),
  ]);

  if (!note || !revision) {
    return NextResponse.json({ error: "Revision not found" }, { status: 404 });
  }

  const restored = await prisma.$transaction(async (tx) => {
    // Capture the current state so a restore is itself reversible.
    await createRevision(tx, note);

    return tx.note.update({
      where: { id: note.id },
      data: {
        title: revision.title,
        content: revision.content,
        tags: revision.tags,
        pinned: revision.pinned,
      },
    });
  });

  return NextResponse.json(serializeNote(restored), {
    headers: { "Cache-Control": "no-store" },
  });
}
