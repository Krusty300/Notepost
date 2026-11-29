import { NextResponse } from "next/server";
import { z } from "zod";

import type { Note as PrismaNote } from "@/generated/prisma/client";
import { NOTE_KINDS, writeKindPropertyTags } from "@/lib/note-properties";
import {
  getNotebooks,
  NotebookNotFoundError,
  resolveNotebookId,
} from "@/lib/notebook-query";
import {
  getNoteTags,
  serializeNote,
} from "@/lib/notes-query";
import {
  BULK_ACTIONS,
  type BulkNotesResponse,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { createRevision, hasMeaningfulUpdate } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";

const bulkNotesSchema = z
  .object({
    ids: z.array(z.string().min(1)).min(1).max(200),
    action: z.enum([...BULK_ACTIONS]),
    tag: z.string().trim().min(1).max(30).optional(),
    kind: z.enum([...NOTE_KINDS]).optional(),
    notebookId: z.string().trim().min(1).max(100).nullable().optional(),
  })
  .refine(
    (value) =>
      value.action !== "addTag" && value.action !== "removeTag"
        ? true
        : Boolean(value.tag),
    { message: "A tag is required for tag actions", path: ["tag"] },
  )
  .refine(
    (value) => value.action !== "setKind" || Boolean(value.kind),
    { message: "A kind is required for kind changes", path: ["kind"] },
  )
  .refine(
    (value) =>
      value.action !== "moveToNotebook" ||
      Object.prototype.hasOwnProperty.call(value, "notebookId"),
    {
      message: "A notebook is required for move actions",
      path: ["notebookId"],
    },
  );

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bulkNotesSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid bulk action", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const ids = Array.from(new Set(parsed.data.ids));
  const { action } = parsed.data;
  const tag = parsed.data.tag?.replace(/^#/, "") || undefined;
  let notebookId: string | null | undefined;

  if (action === "moveToNotebook") {
    try {
      notebookId = await resolveNotebookId(user.id, parsed.data.notebookId ?? null);
    } catch (error) {
      if (error instanceof NotebookNotFoundError) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      throw error;
    }
  }

  const notes = await prisma.note.findMany({
    where: { id: { in: ids }, userId: user.id, deletedAt: null },
  });

  let updatedNotes: PrismaNote[] = [];

  if (action === "pin" || action === "unpin") {
    await prisma.note.updateMany({
      where: { id: { in: ids }, userId: user.id, deletedAt: null },
      data: { pinned: action === "pin" },
    });

    updatedNotes = await prisma.note.findMany({
      where: { id: { in: ids }, userId: user.id, deletedAt: null },
    });
  } else if (action === "delete") {
    await prisma.note.updateMany({
      where: { id: { in: ids }, userId: user.id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  } else if (action === "moveToNotebook") {
    await prisma.note.updateMany({
      where: { id: { in: ids }, userId: user.id, deletedAt: null },
      data: { notebookId: notebookId ?? null },
    });

    updatedNotes = await prisma.note.findMany({
      where: { id: { in: ids }, userId: user.id, deletedAt: null },
    });
  } else if (action === "setKind") {
    const kind = parsed.data.kind!;
    updatedNotes = await prisma.$transaction(async (tx) => {
      const updates: PrismaNote[] = [];

      for (const note of notes) {
        const tags = writeKindPropertyTags(
          note.tags,
          { kind },
          kind,
          { stripDisallowed: true },
        );

        if (hasMeaningfulUpdate(note, { tags })) {
          await createRevision(tx, note);
        }

        updates.push(
          await tx.note.update({
            where: { id: note.id },
            data: { tags },
          }),
        );
      }

      return updates;
    });
  } else if (tag) {
    updatedNotes = await prisma.$transaction(async (tx) => {
      const updates: PrismaNote[] = [];

      for (const note of notes) {
        const tags =
          action === "addTag"
            ? Array.from(new Set([...note.tags, tag])).slice(0, 10)
            : note.tags.filter((item) => item !== tag);

        if (hasMeaningfulUpdate(note, { tags })) {
          await createRevision(tx, note);
        }

        updates.push(
          await tx.note.update({
            where: { id: note.id },
            data: { tags },
          }),
        );
      }

      return updates;
    });
  }

  const response: BulkNotesResponse = {
    notes: updatedNotes.map(serializeNote),
    tags: await getNoteTags(user.id),
    notebooks: await getNotebooks(user.id),
  };

  return NextResponse.json(response);
}
