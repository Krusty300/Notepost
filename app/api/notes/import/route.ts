import { NextResponse } from "next/server";

import { extractImageIds, remapImageReferences } from "@/lib/images-shared";
import { resolveImportNotes } from "@/lib/import-conflicts";
import {
  ensureNotebooks,
  getNotebooks,
  notebookLookupKey,
} from "@/lib/notebook-query";
import {
  importRequestSchema,
  validateImportImages,
} from "@/lib/import-request";
import { getNoteTags } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";
import { createRevision } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = importRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import file", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { mode, conflictStrategy, notebooks, notes, images = [] } = parsed.data;
  const imageError = validateImportImages(images);

  if (imageError) {
    return NextResponse.json({ error: imageError }, { status: 413 });
  }

  const notebookIds = await ensureNotebooks(user.id, [
    ...notebooks,
    ...notes.map((note) => note.notebook),
  ]);
  const notebookIdFor = (notebook: string | null | undefined) =>
    notebook ? notebookIds.get(notebookLookupKey(notebook)) ?? null : null;

  const existing = await queryLog("import.existing", () =>
    prisma.note.findMany({
      where: { userId: user.id, deletedAt: null },
    }),
  );
  const resolution =
    mode === "replace"
      ? {
          create: notes,
          update: [],
          skipped: 0,
          renamed: 0,
          conflicts: [],
        }
      : resolveImportNotes(notes, existing, conflictStrategy);

  const writtenNotes = [
    ...resolution.create,
    ...resolution.update.map((entry) => entry.note),
  ];
  const referencedImageIds = new Set(
    writtenNotes.flatMap((note) => extractImageIds(note.content)),
  );
  const importedImages = images.filter((image) =>
    referencedImageIds.has(image.id),
  );

  const imageIdMap: Record<string, string> = {};

  await queryLog("import.apply", () =>
    prisma.$transaction(async (tx) => {
    if (mode === "replace") {
      await tx.note.deleteMany({ where: { userId: user.id } });
      await tx.noteImage.deleteMany({ where: { userId: user.id } });
    }

    for (const image of importedImages) {
      const bytes = Buffer.from(image.data, "base64");
      const created = await tx.noteImage.create({
        data: {
          name: image.name,
          mimeType: image.mimeType,
          size: bytes.byteLength,
          data: new Uint8Array(bytes),
          userId: user.id,
          ...(image.createdAt ? { createdAt: new Date(image.createdAt) } : {}),
        },
      });

      imageIdMap[image.id] = created.id;
    }

    for (const update of resolution.update) {
      const current = existing.find((note) => note.id === update.id);
      if (!current) continue;

      await createRevision(tx, current);

      const {
        title,
        content,
        tags,
        pinned,
        notebook,
        createdAt,
        updatedAt,
        deletedAt,
      } = update.note;

      await tx.note.update({
        where: { id: update.id },
        data: {
          title,
          content: remapImageReferences(content, imageIdMap),
          tags,
          pinned,
          notebookId: notebookIdFor(notebook),
          ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
          ...(updatedAt ? { updatedAt: new Date(updatedAt) } : {}),
          ...(deletedAt ? { deletedAt: new Date(deletedAt) } : { deletedAt: null }),
        },
      });
    }

    for (const note of resolution.create) {
      await tx.note.create({
        data: {
          title: note.title,
          content: remapImageReferences(note.content, imageIdMap),
          tags: note.tags,
          pinned: note.pinned,
          notebookId: notebookIdFor(note.notebook),
          userId: user.id,
          ...(note.createdAt ? { createdAt: new Date(note.createdAt) } : {}),
          ...(note.updatedAt ? { updatedAt: new Date(note.updatedAt) } : {}),
          ...(note.deletedAt
            ? { deletedAt: new Date(note.deletedAt) }
            : { deletedAt: null }),
        },
      });
    }
  }));

  return NextResponse.json({
    imported: resolution.create.length + resolution.update.length,
    importedImages: importedImages.length,
    created: resolution.create.length,
    updated: resolution.update.length,
    skipped: resolution.skipped,
    renamed: resolution.renamed,
    conflicts: resolution.conflicts.length,
    mode,
    conflictStrategy,
    tags: await getNoteTags(user.id),
    notebooks: await getNotebooks(user.id),
  });
}
