import { z } from "zod";
import { NextResponse } from "next/server";

import type { Note as DbNote } from "@/generated/prisma/client";
import {
  createImportResolver,
  IMPORT_CONFLICT_STRATEGIES,
  type ImportResolutionStep,
} from "@/lib/import-conflicts";
import { readJsonLines } from "@/lib/import-stream";
import {
  extractImageIds,
  remapImageReferences,
  MAX_IMAGE_BYTES,
} from "@/lib/images-shared";
import {
  backupImageSchema,
  importedNoteSchema,
  MAX_IMPORT_IMAGE_BYTES,
  MAX_IMPORT_IMAGES,
  MAX_IMPORT_NOTES,
} from "@/lib/notes-files";
import {
  ensureNotebooks,
  getNotebooks,
  notebookLookupKey,
} from "@/lib/notebook-query";
import { MAX_NOTEBOOKS, normalizeNotebookName } from "@/lib/notes-shared";
import { getNoteTags } from "@/lib/notes-query";
import { queryLog } from "@/lib/query-timing";
import { prisma } from "@/lib/prisma";
import { createRevision } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const IMAGE_BATCH_SIZE = 25;
const NOTE_BATCH_SIZE = 100;

const headerSchema = z.object({
  type: z.literal("meta"),
  mode: z.enum(["merge", "replace"]),
  conflictStrategy: z.enum([...IMPORT_CONFLICT_STRATEGIES]),
  noteCount: z.number().int().min(0).max(MAX_IMPORT_NOTES),
  imageCount: z.number().int().min(0).max(MAX_IMPORT_IMAGES),
  notebooks: z.array(z.string().max(120)).max(MAX_NOTEBOOKS).default([]),
});

const imageRecordSchema = z.object({
  type: z.literal("image"),
  image: backupImageSchema,
});

const noteRecordSchema = z.object({
  type: z.literal("note"),
  note: importedNoteSchema,
});

const endRecordSchema = z.object({ type: z.literal("end") });

class ImportStreamError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function parseLine(line: string): unknown {
  try {
    return JSON.parse(line) as unknown;
  } catch {
    throw new ImportStreamError("An import record was not valid JSON.");
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const lines = readJsonLines(request.body, request.signal);
  const first = await lines.next();

  if (first.done) {
    return NextResponse.json(
      { error: "The import stream is empty." },
      { status: 400 },
    );
  }

  const header = headerSchema.safeParse(parseLine(first.value));

  if (!header.success) {
    return NextResponse.json(
      { error: "The import stream header is invalid." },
      { status: 400 },
    );
  }

  const { mode, conflictStrategy, noteCount, imageCount, notebooks } =
    header.data;

  const seenNotebookNames = new Set<string>();
  for (const name of notebooks) {
    const normalized = normalizeNotebookName(name);
    if (normalized) seenNotebookNames.add(normalized);
  }

  let notebookIds = await ensureNotebooks(user.id, seenNotebookNames);
  const notebookIdFor = (notebook: string | null | undefined) =>
    notebook ? notebookIds.get(notebookLookupKey(notebook)) ?? null : null;
  const syncNotebooks = async () => {
    if (seenNotebookNames.size === 0) return;
    const resolved = await ensureNotebooks(user.id, seenNotebookNames);
    notebookIds = new Map([...notebookIds, ...resolved]);
  };

  const [existing, replaceNoteIds, replaceImageIds] = await queryLog(
    "import.stream.existing",
    () =>
      Promise.all([
        mode === "replace"
          ? Promise.resolve([] as DbNote[])
          : prisma.note.findMany({
              where: { userId: user.id, deletedAt: null },
            }),
        mode === "replace"
          ? prisma.note.findMany({
              where: { userId: user.id },
              select: { id: true },
            })
          : Promise.resolve([] as Array<{ id: string }>),
        mode === "replace"
          ? prisma.noteImage.findMany({
              where: { userId: user.id },
              select: { id: true },
            })
          : Promise.resolve([] as Array<{ id: string }>),
      ]),
  );

  const existingById = new Map(existing.map((note) => [note.id, note]));
  const resolveNote = createImportResolver(existing, conflictStrategy);
  const imageIdMap: Record<string, string> = {};
  const createdNoteIds: string[] = [];
  const createdImageIds: string[] = [];
  const createdRevisionIds: string[] = [];
  const updatedSnapshots: DbNote[] = [];
  const referencedImageIds = new Set<string>();

  let pendingImages: z.infer<typeof backupImageSchema>[] = [];
  let pendingNotes: ImportResolutionStep[] = [];
  let seenImages = 0;
  let seenNotes = 0;
  let imageBytes = 0;
  let created = 0;
  let updated = 0;
  let skipped = 0;
  let renamed = 0;
  let conflicts = 0;
  let sawEnd = false;

  const flushImages = async () => {
    if (pendingImages.length === 0) return;
    const batch = pendingImages;
    pendingImages = [];

    const rows = await queryLog("import.stream.images", () =>
      prisma.$transaction(
        batch.map((image) => {
          const bytes = Buffer.from(image.data, "base64");
          return prisma.noteImage.create({
            data: {
              name: image.name,
              mimeType: image.mimeType,
              size: bytes.byteLength,
              data: new Uint8Array(bytes),
              userId: user.id,
              ...(image.createdAt ? { createdAt: new Date(image.createdAt) } : {}),
            },
          });
        }),
      ),
    );

    batch.forEach((image, index) => {
      const row = rows[index];
      if (!row) return;
      imageIdMap[image.id] = row.id;
      createdImageIds.push(row.id);
    });
  };

  const flushNotes = async () => {
    if (pendingNotes.length === 0) return;
    await syncNotebooks();

    const batch = pendingNotes;
    pendingNotes = [];

    await queryLog("import.stream.notes", () =>
      prisma.$transaction(async (tx) => {
        for (const step of batch) {
          if (step.action === "skip") continue;

          if (step.action === "update") {
            const current = existingById.get(step.id);
            if (!current) continue;

            const revision = await createRevision(tx, current);
            createdRevisionIds.push(revision.id);
            if (!updatedSnapshots.some((item) => item.id === current.id)) {
              updatedSnapshots.push(current);
            }

            const {
              title,
              content,
              tags,
              pinned,
              notebook,
              createdAt,
              updatedAt,
              deletedAt,
            } = step.note;

            await tx.note.update({
              where: { id: step.id },
              data: {
                title,
                content: remapImageReferences(content, imageIdMap),
                tags,
                pinned,
                notebookId: notebookIdFor(notebook),
                ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
                ...(updatedAt ? { updatedAt: new Date(updatedAt) } : {}),
                ...(deletedAt
                  ? { deletedAt: new Date(deletedAt) }
                  : { deletedAt: null }),
              },
            });
            continue;
          }

          const {
            title,
            content,
            tags,
            pinned,
            notebook,
            createdAt,
            updatedAt,
            deletedAt,
          } = step.note;

          const row = await tx.note.create({
            data: {
              title,
              content: remapImageReferences(content, imageIdMap),
              tags,
              pinned,
              notebookId: notebookIdFor(notebook),
              userId: user.id,
              ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
              ...(updatedAt ? { updatedAt: new Date(updatedAt) } : {}),
              ...(deletedAt
                ? { deletedAt: new Date(deletedAt) }
                : { deletedAt: null }),
            },
          });
          createdNoteIds.push(row.id);
        }
      }),
    );
  };

  const rollback = async () => {
    await queryLog("import.stream.rollback", () =>
      prisma.$transaction(async (tx) => {
        if (createdNoteIds.length > 0) {
          await tx.note.deleteMany({
            where: { id: { in: createdNoteIds }, userId: user.id },
          });
        }

        for (const snapshot of updatedSnapshots) {
          await tx.note.update({
            where: { id: snapshot.id },
            data: {
              title: snapshot.title,
              content: snapshot.content,
              tags: snapshot.tags,
              pinned: snapshot.pinned,
              createdAt: snapshot.createdAt,
              updatedAt: snapshot.updatedAt,
              deletedAt: snapshot.deletedAt,
            },
          });
        }

        if (createdRevisionIds.length > 0) {
          await tx.noteRevision.deleteMany({
            where: { id: { in: createdRevisionIds }, userId: user.id },
          });
        }

        if (createdImageIds.length > 0) {
          await tx.noteImage.deleteMany({
            where: { id: { in: createdImageIds }, userId: user.id },
          });
        }
      }),
    );
  };

  try {
    for await (const line of lines) {
      const json = parseLine(line);
      const kind =
        json && typeof json === "object"
          ? (json as { type?: unknown }).type
          : null;

      if (kind === "meta") {
        throw new ImportStreamError("The import header may only appear once.");
      }

      if (kind === "image") {
        const record = imageRecordSchema.safeParse(json);

        if (!record.success) {
          throw new ImportStreamError("An imported image is invalid.");
        }

        seenImages += 1;
        if (seenImages > imageCount || seenImages > MAX_IMPORT_IMAGES) {
          throw new ImportStreamError(
            "The import contained more images than the preview.",
            413,
          );
        }

        const bytes = Buffer.from(record.data.image.data, "base64").byteLength;
        imageBytes += bytes;

        if (bytes > MAX_IMAGE_BYTES || imageBytes > MAX_IMPORT_IMAGE_BYTES) {
          throw new ImportStreamError(
            "The imported images exceed the size limit.",
            413,
          );
        }

        pendingImages.push(record.data.image);
        if (pendingImages.length >= IMAGE_BATCH_SIZE) await flushImages();
        continue;
      }

      if (kind === "note") {
        await flushImages();

        const record = noteRecordSchema.safeParse(json);

        if (!record.success) {
          throw new ImportStreamError("An imported note is invalid.");
        }

        const noteNotebook = normalizeNotebookName(record.data.note.notebook ?? "");
        if (noteNotebook) seenNotebookNames.add(noteNotebook);

        seenNotes += 1;
        if (seenNotes > noteCount || seenNotes > MAX_IMPORT_NOTES) {
          throw new ImportStreamError(
            "The import contained more notes than the preview.",
            413,
          );
        }

        const step = resolveNote(record.data.note, seenNotes - 1);
        if (step.conflict) conflicts += 1;
        if (step.action === "skip") skipped += 1;
        if (step.action === "update") updated += 1;
        if (step.action === "create") {
          created += 1;
          if (step.renamed) renamed += 1;
        }

        if (step.action !== "skip") {
          for (const id of extractImageIds(step.note.content)) {
            referencedImageIds.add(id);
          }
        }

        pendingNotes.push(step);
        if (pendingNotes.length >= NOTE_BATCH_SIZE) await flushNotes();
        continue;
      }

      if (kind === "end") {
        endRecordSchema.parse(json);
        sawEnd = true;
        break;
      }

      throw new ImportStreamError("The import contained an unknown record.");
    }

    if (!sawEnd) {
      throw new ImportStreamError("The import stream ended unexpectedly.");
    }

    if (seenNotes !== noteCount || seenImages !== imageCount) {
      throw new ImportStreamError(
        "The imported record counts did not match the preview.",
      );
    }

    await flushImages();
    await flushNotes();

    const usedImageIds = Array.from(referencedImageIds)
      .map((oldId) => imageIdMap[oldId])
      .filter((id): id is string => Boolean(id));
    const unusedImageIds = createdImageIds.filter(
      (id) => !usedImageIds.includes(id),
    );

    if (unusedImageIds.length > 0) {
      await queryLog("import.stream.prune images", () =>
        prisma.noteImage.deleteMany({
          where: { id: { in: unusedImageIds }, userId: user.id },
        }),
      );
    }

    if (mode === "replace") {
      await queryLog("import.stream.replace cleanup", () =>
        prisma.$transaction([
          prisma.note.deleteMany({
            where: {
              id: { in: replaceNoteIds.map((row) => row.id) },
              userId: user.id,
            },
          }),
          prisma.noteImage.deleteMany({
            where: {
              id: { in: replaceImageIds.map((row) => row.id) },
              userId: user.id,
            },
          }),
        ]),
      );
    }

    const tags = await getNoteTags(user.id);

    return NextResponse.json({
      imported: created + updated,
      importedImages: usedImageIds.length,
      created,
      updated,
      skipped,
      renamed,
      conflicts,
      mode,
      conflictStrategy,
      tags,
      notebooks: await getNotebooks(user.id),
    });
  } catch (error) {
    let rollbackFailed = false;
    try {
      await rollback();
    } catch (rollbackError) {
      rollbackFailed = true;
      console.error("Stream import rollback failed", rollbackError);
    }

    const status = rollbackFailed
      ? 500
      : error instanceof ImportStreamError
        ? error.status
        : 400;
    const message = rollbackFailed
      ? "The import failed and its partial changes could not be rolled back."
      : error instanceof Error
        ? error.message
        : "The import stream could not be applied.";

    return NextResponse.json({ error: message, rollbackFailed }, { status });
  }
}
