import { NextResponse } from "next/server";

import type { TagMutationResponse, TagsResponse } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import {
  deleteTag,
  DuplicateTagError,
  ReservedTagError,
  TagNotFoundError,
  updateTag,
} from "@/lib/tag-directory";
import { tagUpdateSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(error: unknown) {
  if (error instanceof TagNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof DuplicateTagError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof ReservedTagError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  throw error;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = tagUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid tag", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const { tag, stats, tags } = await updateTag(user.id, id, parsed.data);
    const response: TagMutationResponse = {
      tag,
      tags,
      updated: stats.updated,
    };
    return NextResponse.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  try {
    const { stats, tags } = await deleteTag(user.id, id);
    const response: TagsResponse & { removed: number } = {
      tags,
      removed: stats.updated,
    };
    return NextResponse.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
