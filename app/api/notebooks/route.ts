import { NextResponse } from "next/server";

import {
  createNotebook,
  DuplicateNotebookError,
  getNotebooks,
  NotebookLimitError,
} from "@/lib/notebook-query";
import type { NotebookMutationResponse } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";
import { notebookCreateSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ notebooks: await getNotebooks(user.id) });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = notebookCreateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid notebook", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const notebook = await createNotebook(user.id, parsed.data.name);
    const response: NotebookMutationResponse = {
      notebook,
      notebooks: await getNotebooks(user.id),
    };
    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateNotebookError || error instanceof NotebookLimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
