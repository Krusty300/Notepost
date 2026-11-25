import {
  extractImageIds,
  imageUrl,
  stripImageReferences,
  type NoteImageMeta,
} from "@/lib/images-shared";
import { prisma } from "@/lib/prisma";

export function serializeImageMeta(image: {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date | string;
}): NoteImageMeta {
  return {
    id: image.id,
    name: image.name,
    mimeType: image.mimeType,
    size: image.size,
    url: imageUrl(image.id),
    createdAt:
      typeof image.createdAt === "string"
        ? image.createdAt
        : image.createdAt.toISOString(),
  };
}

export async function stripImageFromNotes(userId: string, imageId: string) {
  const notes = await prisma.note.findMany({
    where: { userId, content: { contains: imageUrl(imageId) } },
    select: { id: true, content: true },
  });

  await prisma.$transaction(
    notes.map((note) =>
      prisma.note.update({
        where: { id: note.id },
        data: { content: stripImageReferences(note.content, imageId) },
      }),
    ),
  );
}

export async function pruneUnusedImages(userId: string) {
  const [notes, images] = await Promise.all([
    prisma.note.findMany({
      where: { userId },
      select: { content: true },
    }),
    prisma.noteImage.findMany({
      where: { userId },
      select: { id: true },
    }),
  ]);

  const usedIds = new Set(notes.flatMap((note) => extractImageIds(note.content)));
  const unusedIds = images
    .map((image) => image.id)
    .filter((id) => !usedIds.has(id));

  if (unusedIds.length === 0) return;

  await prisma.noteImage.deleteMany({
    where: { id: { in: unusedIds }, userId },
  });
}
