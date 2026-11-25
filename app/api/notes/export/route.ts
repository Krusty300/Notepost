import { NextResponse } from "next/server";

import { buildNotesBackup } from "@/lib/backups";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const backup = await buildNotesBackup(user.id);

  return NextResponse.json(backup, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": 'attachment; filename="notes-backup.json"',
    },
  });
}
