import { NextResponse } from "next/server";

import {
  deleteNotebook,
  DuplicateNotebookError,
  getNotebooks,
  NotebookNotFoundError,
  renameNotebook,
} from "@/lib/notebook-query";
import type {
  NotebookMutationResponse,
  NotebooksResponse,
} from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import { notebookUpdateSchema } from "@/lib/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function errorResponse(error: unknown) {
  if (error instanceof NotebookNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof DuplicateNotebookError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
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
  const parsed = notebookUpdateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid notebook", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const notebook = await renameNotebook(user.id, id, parsed.data.name);
    if (!notebook) throw new NotebookNotFoundError();

    const response: NotebookMutationResponse = {
      notebook,
      notebooks: await getNotebooks(user.id),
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
    const deleted = await deleteNotebook(user.id, id);
    if (!deleted) throw new NotebookNotFoundError();

    const response: NotebooksResponse = {
      notebooks: await getNotebooks(user.id),
    };
    return NextResponse.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
