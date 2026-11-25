import type { Backup } from "@/generated/prisma/client";
import {
  BACKUP_LIMIT,
  SCHEDULED_BACKUP_LIMIT,
  type BackupMeta,
} from "@/lib/notes-shared";
import { getNotebooks } from "@/lib/notebook-query";
import {
  NOTES_BACKUP_VERSION,
  type ImportedNote,
  type NotesBackup,
} from "@/lib/notes-files";
import { queryLog } from "@/lib/query-timing";
import { prisma } from "@/lib/prisma";
import { serializeNote, type NoteRow } from "@/lib/notes-query";

export type BackupSource = "manual" | "scheduled";

const EXPORT_BATCH_SIZE = 100;

export function serializeBackup(backup: Backup): BackupMeta {
  return {
    id: backup.id,
    source: backup.source === "scheduled" ? "scheduled" : "manual",
    label: backup.label,
    size: backup.size,
    notes: backup.notes,
    images: backup.images,
    createdAt: backup.createdAt.toISOString(),
  };
}

function backupNote(
  note: NoteRow,
  notebookNames: Map<string, string>,
): ImportedNote {
  const serialized = serializeNote(note);

  return {
    title: serialized.title,
    content: serialized.content,
    tags: serialized.tags,
    pinned: serialized.pinned,
    ...(serialized.notebookId && notebookNames.has(serialized.notebookId)
      ? { notebook: notebookNames.get(serialized.notebookId) }
      : {}),
    createdAt: serialized.createdAt,
    updatedAt: serialized.updatedAt,
    ...(serialized.deletedAt ? { deletedAt: serialized.deletedAt } : {}),
  };
}

function backupImage(image: {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: Uint8Array;
  createdAt: Date;
}) {
  return {
    id: image.id,
    name: image.name,
    mimeType: image.mimeType,
    size: image.size,
    data: Buffer.from(image.data).toString("base64"),
    createdAt: image.createdAt.toISOString(),
  };
}

export async function buildNotesBackup(userId: string): Promise<NotesBackup> {
  const [notes, images, notebooks] = await queryLog("backup.build", () =>
    Promise.all([
      prisma.note.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.noteImage.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
      }),
      getNotebooks(userId),
    ]),
  );
  const names = new Map(notebooks.map((notebook) => [notebook.id, notebook.name]));

  return {
    app: "notes",
    version: NOTES_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    notebooks: notebooks.map((notebook) => notebook.name),
    notes: notes.map((note) => backupNote(note, names)),
    images: images.map(backupImage),
  };
}

/**
 * Stream the same JSON backup schema in bounded batches so large exports never
 * need to hold every note and image in memory at once.
 */
export function streamNotesBackup(
  userId: string,
  signal?: AbortSignal,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let cancelled = false;

  const write = (
    controller: ReadableStreamDefaultController<Uint8Array>,
    text: string,
  ) => {
    if (!cancelled) controller.enqueue(encoder.encode(text));
  };

  const aborted = () => cancelled || signal?.aborted === true;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const exportedAt = new Date().toISOString();
        const notebooks = await getNotebooks(userId);
        const notebookNames = new Map(
          notebooks.map((notebook) => [notebook.id, notebook.name]),
        );

        write(
          controller,
          `{"app":"notes","version":${NOTES_BACKUP_VERSION},"exportedAt":${JSON.stringify(exportedAt)},"notebooks":${JSON.stringify(notebooks.map((notebook) => notebook.name))},"notes":[`,
        );

        let lastNoteId = "";
        let noteCount = 0;

        for (;;) {
          if (aborted()) break;

          const notes = await queryLog("backup.export.notes", () =>
            prisma.note.findMany({
              where: {
                userId,
                ...(lastNoteId ? { id: { gt: lastNoteId } } : {}),
              },
              orderBy: { id: "asc" },
              take: EXPORT_BATCH_SIZE,
            }),
          );

          if (notes.length === 0) break;

          for (const note of notes) {
            write(
              controller,
              `${noteCount === 0 ? "" : ","}${JSON.stringify(backupNote(note, notebookNames))}`,
            );
            noteCount += 1;
          }

          lastNoteId = notes[notes.length - 1].id;
          if (notes.length < EXPORT_BATCH_SIZE) break;
        }

        write(controller, '],"images":[');

        let lastImageId = "";
        let imageCount = 0;

        for (;;) {
          if (aborted()) break;

          const images = await queryLog("backup.export.images", () =>
            prisma.noteImage.findMany({
              where: {
                userId,
                ...(lastImageId ? { id: { gt: lastImageId } } : {}),
              },
              orderBy: { id: "asc" },
              take: EXPORT_BATCH_SIZE,
            }),
          );

          if (images.length === 0) break;

          for (const image of images) {
            write(
              controller,
              `${imageCount === 0 ? "" : ","}${JSON.stringify(backupImage(image))}`,
            );
            imageCount += 1;
          }

          lastImageId = images[images.length - 1].id;
          if (images.length < EXPORT_BATCH_SIZE) break;
        }

        write(controller, "]}");
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel() {
      cancelled = true;
    },
  });
}

export async function createBackup(
  userId: string,
  source: BackupSource,
  label?: string,
): Promise<BackupMeta> {
  const backupData = await buildNotesBackup(userId);
  const json = JSON.stringify(backupData);

  const created = await queryLog("backup.create", () =>
    prisma.backup.create({
      data: {
        userId,
        source,
        label: label?.slice(0, 120) ?? null,
        data: json,
        size: Buffer.byteLength(json, "utf8"),
        notes: backupData.notes.length,
        images: backupData.images?.length ?? 0,
      },
    }),
  );

  // Keep scheduled runs bounded and cap total stored snapshots per user.
  const [scheduledOverflow, totalOverflow] = await queryLog(
    "backup.find overflow",
    () =>
      Promise.all([
        prisma.backup.findMany({
          where: { userId, source: "scheduled" },
          orderBy: { createdAt: "desc" },
          select: { id: true },
          skip: SCHEDULED_BACKUP_LIMIT,
        }),
        prisma.backup.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          select: { id: true },
          skip: BACKUP_LIMIT,
        }),
      ]),
  );

  const staleIds = Array.from(
    new Set([...scheduledOverflow, ...totalOverflow].map((row) => row.id)),
  );

  if (staleIds.length > 0) {
    await queryLog("backup.delete overflow", () =>
      prisma.backup.deleteMany({ where: { id: { in: staleIds }, userId } }),
    );
  }

  return serializeBackup(created);
}
