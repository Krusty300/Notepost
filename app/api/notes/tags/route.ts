import { NextResponse } from "next/server";

import { getNoteTags } from "@/lib/notes-query";
import type { TagEditResponse } from "@/lib/notes-shared";
import { applyTagEdit, hasTag, sameTag } from "@/lib/tag-manager";
import { prisma } from "@/lib/prisma";
import { createRevision } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";
import { tagEditSchema } from "@/lib/validations";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) return errorResponse("Unauthorized", 401);

  const body = await request.json().catch(() => null);
  const parsed = tagEditSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tag edit", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { mode, source, target } = parsed.data;
  const notes = await prisma.note.findMany({ where: { userId: user.id } });

  if (!notes.some((note) => hasTag(note.tags, source))) {
    return errorResponse("That tag does not exist.", 404);
  }

  const targetExists = notes.some((note) => hasTag(note.tags, target));
  const isCaseOnlyRename = sameTag(source, target);

  if (mode === "rename" && targetExists && !isCaseOnlyRename) {
    return errorResponse(
      "That tag already exists. Merge the tags instead.",
      409,
    );
  }

  if (mode === "merge" && !targetExists && !isCaseOnlyRename) {
    return errorResponse("Merge into a tag that already exists.", 400);
  }

  const affected = notes.filter((note) => hasTag(note.tags, source));
  let updated = 0;
  let activeUpdated = 0;
  let trashedUpdated = 0;

  await prisma.$transaction(async (tx) => {
    for (const note of affected) {
      const tags = applyTagEdit(note.tags, source, target);

      if (JSON.stringify(tags) === JSON.stringify(note.tags)) continue;

      await createRevision(tx, note);
      await tx.note.update({ where: { id: note.id }, data: { tags } });
      updated += 1;

      if (note.deletedAt) trashedUpdated += 1;
      else activeUpdated += 1;
    }
  });

  const response: TagEditResponse = {
    tags: await getNoteTags(user.id),
    updated,
    activeUpdated,
    trashedUpdated,
  };

  return NextResponse.json(response);
}
