import { NextResponse } from "next/server";

import {
  NotebookNotFoundError,
  resolveNotebookId,
} from "@/lib/notebook-query";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { createRevision, hasMeaningfulUpdate } from "@/lib/revisions";
import { recordTaskCompletion } from "@/lib/task-stats";
import { noteUpdateSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
  });

  if (!note) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  return NextResponse.json(note);
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const existing = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
  });

  if (!existing) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = noteUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid note", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { expectedUpdatedAt, ...updateFields } = parsed.data;
  if (
    expectedUpdatedAt &&
    existing.updatedAt.toISOString() !== expectedUpdatedAt
  ) {
    return NextResponse.json(
      { error: "This note changed since you opened it. Refresh before trying again." },
      { status: 409 },
    );
  }

  try {
    const notebookId =
      updateFields.notebookId === undefined
        ? undefined
        : await resolveNotebookId(user.id, updateFields.notebookId);
    const data = {
      ...updateFields,
      ...(notebookId === undefined ? {} : { notebookId }),
    };

    const note = await prisma.$transaction(async (tx) => {
      const updated = await tx.note.update({
        where: { id },
        data,
      });

      if (hasMeaningfulUpdate(existing, data)) {
        await createRevision(tx, existing);
      }

      await recordTaskCompletion(tx, {
        userId: user.id,
        noteId: id,
        tagsBefore: existing.tags,
        tagsAfter: Array.isArray(data.tags) ? data.tags : existing.tags,
      });

      return updated;
    });

    return NextResponse.json(note);
  } catch (error) {
    if (error instanceof NotebookNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const deletedAt = new Date();
  const updated = await prisma.note.updateMany({
    where: { id, userId: user.id, deletedAt: null },
    data: { deletedAt },
  });

  if (updated.count === 0) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, deletedAt: deletedAt.toISOString() });
}
