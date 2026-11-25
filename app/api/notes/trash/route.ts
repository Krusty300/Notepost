import { NextResponse } from "next/server";

import { deleteOrphanImages } from "@/lib/image-store";
import { getTrashedNotes } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const notes = await getTrashedNotes(user.id);
  return NextResponse.json({ notes }, { headers });
}

export async function DELETE() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const deleted = await prisma.note.deleteMany({
    where: { userId: user.id, deletedAt: { not: null } },
  });

  await deleteOrphanImages(user.id);

  return NextResponse.json({ deleted: deleted.count }, { headers });
}
