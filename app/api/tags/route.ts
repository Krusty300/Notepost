import { NextResponse } from "next/server";

import {
  DuplicateTagError,
  getTags,
  createTag,
  ReservedTagError,
} from "@/lib/tag-directory";
import type { TagMutationResponse, TagsResponse } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import { tagCreateSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const response: TagsResponse = { tags: await getTags(user.id) };
  return NextResponse.json(response);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = tagCreateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tag", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const created = await createTag(user.id, parsed.data);
    const response: TagMutationResponse = {
      tag: created,
      tags: await getTags(user.id, { sync: false }),
      updated: 0,
    };
    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateTagError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof ReservedTagError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
