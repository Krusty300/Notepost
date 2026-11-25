import { NextResponse } from "next/server";

import {
  NOTES_BACKUP_VERSION,
  type NotesBackup,
} from "@/lib/notes-files";
import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [notes, images] = await Promise.all([
    prisma.note.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.noteImage.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const backup: NotesBackup = {
    app: "notes",
    version: NOTES_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    notes: notes.map((note) => {
      const serialized = serializeNote(note);

      return {
        title: serialized.title,
        content: serialized.content,
        tags: serialized.tags,
        pinned: serialized.pinned,
        createdAt: serialized.createdAt,
        updatedAt: serialized.updatedAt,
      };
    }),
    images: images.map((image) => ({
      id: image.id,
      name: image.name,
      mimeType: image.mimeType,
      size: image.size,
      data: Buffer.from(image.data).toString("base64"),
      createdAt: image.createdAt.toISOString(),
    })),
  };

  return NextResponse.json(backup, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": 'attachment; filename="notes-backup.json"',
    },
  });
}
