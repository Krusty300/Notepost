import {
  extractImageIds,
  findImageReferenceSpans,
  imageUrl,
  removeImageSpans,
  stripImageReferences,
  type NoteImageMeta,
} from "@/lib/images-shared";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";

export const IMAGE_LIST_LIMIT = 200;
const IMAGE_ORPHAN_SCAN_LIMIT = 200;
const IMAGE_REFERENCE_BATCH_SIZE = 25;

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

export async function stripImageFromNote(
  userId: string,
  noteId: string,
  imageId: string,
) {
  const note = await prisma.note.findFirst({
    where: { id: noteId, userId },
    select: { id: true, content: true },
  });

  if (!note) return false;

  const spans = findImageReferenceSpans(note.content, imageId);
  if (spans.length === 0) return true;

  await prisma.note.update({
    where: { id: note.id },
    data: { content: removeImageSpans(note.content, spans) },
  });

  return true;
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
// upload. Check each bounded image page against the database instead of
// loading every note and revision into memory to build a usage set.
export async function isImageReferenced(userId: string, imageId: string) {
  const url = imageUrl(imageId);
  const [notes, revisions] = await queryLog("images.find references", () =>
    Promise.all([
      prisma.note.findMany({
        where: { userId, content: { contains: url } },
        select: { content: true },
      }),
      prisma.noteRevision.findMany({
        where: { userId, content: { contains: url } },
        select: { content: true },
      }),
    ]),
  );

  // The database `contains` is only a prefilter: `/api/images/img` also
  // matches `/api/images/img2`. Confirm exact ids before keeping a blob.
  return [...notes, ...revisions].some((record) =>
    extractImageIds(record.content).includes(imageId),
  );
}

export async function getOrphanImages(
  userId: string,
  limit = IMAGE_ORPHAN_SCAN_LIMIT,
): Promise<NoteImageMeta[]> {
  const take = Math.min(Math.max(Math.trunc(limit), 1), IMAGE_ORPHAN_SCAN_LIMIT);
  const images = await queryLog("images.collect usage", () =>
    prisma.noteImage.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take,
    }),
  );

  const orphans: NoteImageMeta[] = [];
  for (
    let index = 0;
    index < images.length;
    index += IMAGE_REFERENCE_BATCH_SIZE
  ) {
    const batch = images.slice(index, index + IMAGE_REFERENCE_BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (image) => ({
        image,
        referenced: await isImageReferenced(userId, image.id),
      })),
    );
    orphans.push(
      ...results
        .filter(({ referenced }) => !referenced)
        .map(({ image }) => serializeImageMeta(image)),
    );
  }

  return orphans;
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
