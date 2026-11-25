import {
  Prisma,
  type Note,
  type NoteRevision,
} from "@/generated/prisma/client";
import {
  REVISION_LIMIT,
  REVISION_RETENTION_DAYS,
  type NoteRevision as SharedNoteRevision,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";

type RevisionClient = Prisma.TransactionClient | typeof prisma;

type NotePatch = Partial<Pick<Note, "title" | "content" | "tags" | "pinned">>;

export function hasMeaningfulUpdate(note: Note, patch: NotePatch) {
  if (patch.title !== undefined && patch.title !== note.title) return true;
  if (patch.content !== undefined && patch.content !== note.content) return true;
  if (
    patch.tags !== undefined &&
    JSON.stringify(patch.tags) !== JSON.stringify(note.tags)
  ) {
    return true;
  }

  return false;
}

export function serializeRevision(revision: NoteRevision): SharedNoteRevision {
  return {
    id: revision.id,
    noteId: revision.noteId,
    title: revision.title,
    content: revision.content,
    tags: revision.tags,
    pinned: revision.pinned,
    createdAt: revision.createdAt.toISOString(),
  };
}

export async function pruneRevisionHistory(client: RevisionClient, noteId: string) {
  const cutoff = new Date(
    Date.now() - REVISION_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );

  await client.noteRevision.deleteMany({
    where: { noteId, createdAt: { lt: cutoff } },
  });

  const overflow = await client.noteRevision.findMany({
    where: { noteId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
    skip: REVISION_LIMIT,
  });

  if (overflow.length === 0) return;

  await client.noteRevision.deleteMany({
    where: { id: { in: overflow.map((revision) => revision.id) } },
  });
}

export async function createRevision(client: RevisionClient, note: Note) {
  const revision = await client.noteRevision.create({
    data: {
      noteId: note.id,
      userId: note.userId,
      title: note.title,
      content: note.content,
      tags: note.tags,
      pinned: note.pinned,
    },
  });

  await pruneRevisionHistory(client, note.id);
  return revision;
}
