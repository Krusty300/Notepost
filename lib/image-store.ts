import {
  extractImageIds,
  imageUrl,
  stripImageReferences,
  type NoteImageMeta,
} from "@/lib/images-shared";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";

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
  const [notes, revisions] = await queryLog("images.find references", () =>
    Promise.all([
      prisma.note.findMany({
        where: { userId, content: { contains: imageUrl(imageId) } },
        select: { id: true, content: true },
      }),
      prisma.noteRevision.findMany({
        where: { userId, content: { contains: imageUrl(imageId) } },
        select: { id: true, content: true },
      }),
    ]),
  );

  await queryLog("images.strip references", () =>
    prisma.$transaction([
      ...notes.map((note) =>
        prisma.note.update({
          where: { id: note.id },
          data: { content: stripImageReferences(note.content, imageId) },
        }),
      ),
      ...revisions.map((revision) =>
        prisma.noteRevision.update({
          where: { id: revision.id },
          data: { content: stripImageReferences(revision.content, imageId) },
        }),
      ),
    ]),
  );
}

// Images belong to the user, not to one note. Trashed notes and revision
// snapshots still count as references so recovery never points at a missing
// upload. Only uploads that no active note, trashed note, or revision uses are
// considered orphans.
async function collectImageUsage(userId: string) {
  const [notes, revisions, images] = await queryLog("images.collect usage", () =>
    Promise.all([
      prisma.note.findMany({
        where: { userId },
        select: { content: true },
      }),
      prisma.noteRevision.findMany({
        where: { userId },
        select: { content: true },
      }),
      prisma.noteImage.findMany({
        where: { userId },
        select: { id: true, name: true, mimeType: true, size: true, createdAt: true },
      }),
    ]),
  );

  const usedIds = new Set([
    ...notes.flatMap((note) => extractImageIds(note.content)),
    ...revisions.flatMap((revision) => extractImageIds(revision.content)),
  ]);

  return { images, usedIds };
}

export async function getOrphanImages(userId: string): Promise<NoteImageMeta[]> {
  const { images, usedIds } = await collectImageUsage(userId);

  return images
    .filter((image) => !usedIds.has(image.id))
    .map(serializeImageMeta);
}

export async function deleteOrphanImages(userId: string) {
  const orphans = await getOrphanImages(userId);

  if (orphans.length === 0) {
    return { deleted: 0, bytes: 0 };
  }

  await queryLog("images.delete orphans", () =>
    prisma.noteImage.deleteMany({
      where: { id: { in: orphans.map((image) => image.id) }, userId },
    }),
  );

  return {
    deleted: orphans.length,
    bytes: orphans.reduce((sum, image) => sum + image.size, 0),
  };
}

export async function pruneUnusedImages(userId: string) {
  await deleteOrphanImages(userId);
}
