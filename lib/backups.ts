import type { Backup } from "@/generated/prisma/client";
import {
  BACKUP_LIMIT,
  SCHEDULED_BACKUP_LIMIT,
  type BackupMeta,
} from "@/lib/notes-shared";
import {
  NOTES_BACKUP_VERSION,
  type NotesBackup,
} from "@/lib/notes-files";
import { serializeNote } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";

export type BackupSource = "manual" | "scheduled";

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

export async function buildNotesBackup(userId: string): Promise<NotesBackup> {
  const [notes, images] = await Promise.all([
    prisma.note.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.noteImage.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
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
        ...(serialized.deletedAt ? { deletedAt: serialized.deletedAt } : {}),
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
}

export async function createBackup(
  userId: string,
  source: BackupSource,
  label?: string,
): Promise<BackupMeta> {
  const backupData = await buildNotesBackup(userId);
  const json = JSON.stringify(backupData);

  const created = await prisma.backup.create({
    data: {
      userId,
      source,
      label: label?.slice(0, 120) ?? null,
      data: json,
      size: Buffer.byteLength(json, "utf8"),
      notes: backupData.notes.length,
      images: backupData.images?.length ?? 0,
    },
  });

  // Keep scheduled runs bounded and cap total stored snapshots per user.
  const [scheduledOverflow, totalOverflow] = await Promise.all([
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
  ]);

  const staleIds = Array.from(
    new Set([...scheduledOverflow, ...totalOverflow].map((row) => row.id)),
  );

  if (staleIds.length > 0) {
    await prisma.backup.deleteMany({ where: { id: { in: staleIds }, userId } });
  }

  return serializeBackup(created);
}
