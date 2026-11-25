import { NextResponse } from "next/server";
import { z } from "zod";

import {
  getNotesPage,
  isInvalidCursorError,
} from "@/lib/notes-query";
import {
  NOTE_PAGE_SIZE,
  NOTE_SORTS,
} from "@/lib/notes-shared";
import {
  NotebookNotFoundError,
  resolveNotebookId,
} from "@/lib/notebook-query";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { noteSchema } from "@/lib/validations";

const notesQuerySchema = z.object({
  q: z.string().trim().max(100).default(""),
  tag: z.string().trim().max(30).default(""),
  tags: z.string().trim().max(300).default(""),
  notebook: z.string().trim().max(100).default(""),
  pinned: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  sort: z.enum([...NOTE_SORTS]).default("pinned"),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(NOTE_PAGE_SIZE),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const parsed = notesQuerySchema.safeParse(Object.fromEntries(searchParams.entries()));

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const page = await getNotesPage({
      userId: user.id,
      ...parsed.data,
    });

    return NextResponse.json(page);
  } catch (error) {
    if (isInvalidCursorError(error)) {
      return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = noteSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid note", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const notebookId = await resolveNotebookId(user.id, parsed.data.notebookId);
    const note = await prisma.note.create({
      data: {
        ...parsed.data,
        notebookId,
        userId: user.id,
      },
    });

    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    if (error instanceof NotebookNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
