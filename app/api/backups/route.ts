import { NextResponse } from "next/server";

import { createBackup, serializeBackup } from "@/lib/backups";
import { serverEnv } from "@/lib/env";
import {
  BACKUP_LIMIT,
  SCHEDULED_BACKUP_LIMIT,
  type BackupsResponse,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const backups = await prisma.backup.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: BACKUP_LIMIT,
  });

  const response: BackupsResponse = {
    backups: backups.map(serializeBackup),
    cronConfigured: Boolean(serverEnv.CRON_SECRET),
    scheduledLimit: SCHEDULED_BACKUP_LIMIT,
  };

  return NextResponse.json(response, { headers });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    label?: unknown;
  } | null;
  const label =
    typeof body?.label === "string" && body.label.trim()
      ? body.label.trim()
      : undefined;

  const backup = await createBackup(user.id, "manual", label);
  return NextResponse.json({ backup }, { status: 201, headers });
}
