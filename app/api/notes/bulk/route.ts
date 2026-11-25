import { NextResponse } from "next/server";

import { pruneUnusedImages } from "@/lib/image-store";
import { z } from "zod";

import type { Note as PrismaNote } from "@/generated/prisma/client";
import {
  getNoteTags,
  serializeNote,
} from "@/lib/notes-query";
import {
  BULK_ACTIONS,
  type BulkNotesResponse,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

const bulkNotesSchema = z
  .object({
    ids: z.array(z.string().min(1)).min(1).max(200),
    action: z.enum([...BULK_ACTIONS]),
    tag: z.string().trim().min(1).max(30).optional(),
  })
  .refine(
    (value) =>
      value.action !== "addTag" && value.action !== "removeTag"
        ? true
        : Boolean(value.tag),
    { message: "A tag is required for tag actions", path: ["tag"] },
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

  const notes = await prisma.note.findMany({
    where: { id: { in: ids }, userId: user.id },
  });

  let updatedNotes: PrismaNote[] = [];

  if (action === "pin" || action === "unpin") {
    await prisma.note.updateMany({
      where: { id: { in: ids }, userId: user.id },
      data: { pinned: action === "pin" },
    });

    updatedNotes = await prisma.note.findMany({
      where: { id: { in: ids }, userId: user.id },
    });
  } else if (action === "delete") {
    await prisma.note.deleteMany({
      where: { id: { in: ids }, userId: user.id },
    });
    await pruneUnusedImages(user.id);
  } else if (tag) {
    updatedNotes = await prisma.$transaction(
      notes.map((note) =>
        prisma.note.update({
          where: { id: note.id },
          data: {
            tags:
              action === "addTag"
                ? Array.from(new Set([...note.tags, tag])).slice(0, 10)
                : note.tags.filter((item) => item !== tag),
          },
        }),
      ),
    );
  }

  const response: BulkNotesResponse = {
    notes: updatedNotes.map(serializeNote),
    tags: await getNoteTags(user.id),
  };

  return NextResponse.json(response);
}
