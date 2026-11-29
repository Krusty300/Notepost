import { NextResponse } from "next/server";

import type { TagMergeResponse } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import {
  DuplicateTagError,
  mergeTags,
  TagNotFoundError,
} from "@/lib/tag-directory";
import { tagMergeSchema } from "@/lib/validations";

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = tagMergeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tag merge", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const { stats, tags } = await mergeTags(
      user.id,
      parsed.data.sourceId,
      parsed.data.targetId,
    );
    const response: TagMergeResponse = { tags, updated: stats.updated };
    return NextResponse.json(response);
  } catch (error) {
    if (error instanceof TagNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof DuplicateTagError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
