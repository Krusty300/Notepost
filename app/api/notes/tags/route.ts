import { NextResponse } from "next/server";

import { getNoteTags } from "@/lib/notes-query";
import type { TagEditResponse } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import {
  DuplicateTagError,
  editTagByName,
  MergeTargetNotFoundError,
  ReservedTagError,
  TagNotFoundError,
} from "@/lib/tag-directory";
import { tagEditSchema } from "@/lib/validations";

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Name-based tag rename/merge kept for older clients. The management pages use
 * `/api/tags` instead; both paths share the same directory mutation helpers.
 */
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

  try {
    const stats = await editTagByName(user.id, mode, source, target);
    const response: TagEditResponse = {
      tags: await getNoteTags(user.id),
      ...stats,
    };
    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof ReservedTagError) {
      return errorResponse(error.message, 400);
    }
    if (error instanceof MergeTargetNotFoundError) {
      return errorResponse(error.message, 400);
    }
    if (error instanceof TagNotFoundError) {
      return errorResponse("That tag does not exist.", 404);
    }
    if (error instanceof DuplicateTagError) {
      return errorResponse(
        "That tag already exists. Merge the tags instead.",
        409,
      );
    }
    throw error;
  }
}
