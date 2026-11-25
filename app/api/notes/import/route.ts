import { NextResponse } from "next/server";
import { z } from "zod";

import { MAX_IMAGE_BYTES, remapImageReferences } from "@/lib/images-shared";
import {
  backupImageSchema,
  MAX_IMPORT_IMAGE_BYTES,
  MAX_IMPORT_IMAGES,
  MAX_IMPORT_NOTES,
  importedNoteSchema,
} from "@/lib/notes-files";
import { getNoteTags } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

const importNotesSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  notes: z.array(importedNoteSchema).min(1).max(MAX_IMPORT_NOTES),
  images: z.array(backupImageSchema).max(MAX_IMPORT_IMAGES).optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = importNotesSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import file", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { mode, notes, images = [] } = parsed.data;

  // Validate the decoded base64 payload, not the size claimed in the backup.
  const decodedSizes = images.map(
    (image) => Buffer.from(image.data, "base64").byteLength,
  );

  if (decodedSizes.some((bytes) => bytes > MAX_IMAGE_BYTES)) {
    return NextResponse.json(
      { error: "An imported image exceeds the 5 MB limit." },
      { status: 413 },
    );
  }

  const totalImageBytes = decodedSizes.reduce((sum, bytes) => sum + bytes, 0);

  if (totalImageBytes > MAX_IMPORT_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "The imported images are too large (100 MB limit)." },
      { status: 413 },
    );
  }

  const imageIdMap: Record<string, string> = {};

  await prisma.$transaction(async (tx) => {
    if (mode === "replace") {
      await tx.note.deleteMany({ where: { userId: user.id } });
      await tx.noteImage.deleteMany({ where: { userId: user.id } });
    }

    for (const image of images) {
      const created = await tx.noteImage.create({
        data: {
          name: image.name,
          mimeType: image.mimeType,
          size: image.size,
          data: new Uint8Array(Buffer.from(image.data, "base64")),
          userId: user.id,
          ...(image.createdAt
            ? { createdAt: new Date(image.createdAt) }
            : {}),
        },
      });

      imageIdMap[image.id] = created.id;
    }

    for (const note of notes) {
      await tx.note.create({
        data: {
          title: note.title,
          content: remapImageReferences(note.content, imageIdMap),
          tags: note.tags,
          pinned: note.pinned,
          userId: user.id,
          ...(note.createdAt ? { createdAt: new Date(note.createdAt) } : {}),
          ...(note.updatedAt ? { updatedAt: new Date(note.updatedAt) } : {}),
        },
      });
    }
  });

  return NextResponse.json({
    imported: notes.length,
    importedImages: images.length,
    mode,
    tags: await getNoteTags(user.id),
  });
}
