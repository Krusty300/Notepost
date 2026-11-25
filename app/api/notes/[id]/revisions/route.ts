import { NextResponse } from "next/server";

import {
  REVISION_LIMIT,
  REVISION_RETENTION_DAYS,
  type RevisionsResponse,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { serializeRevision } from "@/lib/revisions";
import { getCurrentUser } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const headers = { "Cache-Control": "no-store" };

export async function GET(_request: Request, { params }: RouteContext) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const note = await prisma.note.findFirst({
    where: { id, userId: user.id, deletedAt: null },
    select: { id: true },
  });

  if (!note) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  const revisions = await prisma.noteRevision.findMany({
    where: { noteId: id, userId: user.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: REVISION_LIMIT,
  });

  const response: RevisionsResponse = {
    revisions: revisions.map(serializeRevision),
    limit: REVISION_LIMIT,
    retentionDays: REVISION_RETENTION_DAYS,
  };

  return NextResponse.json(response, { headers });
}
