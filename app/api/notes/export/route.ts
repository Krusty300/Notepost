import { NextResponse } from "next/server";

import { streamNotesBackup } from "@/lib/backups";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return new Response(streamNotesBackup(user.id, request.signal), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="notes-backup.json"',
    },
  });
}
