import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { createBackup } from "@/lib/backups";
import { serverEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const BACKUP_BATCH_SIZE = 10;

function isAuthorized(request: Request) {
  const secret = serverEnv.CRON_SECRET;
  const header = request.headers.get("authorization");

  if (!secret || !header?.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);

  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function runScheduledBackups(request: Request) {
  if (!serverEnv.CRON_SECRET) {
    return NextResponse.json(
      { error: "Scheduled backups are not configured" },
      { status: 503, headers },
    );
  }

  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  const totalUsers = await prisma.user.count();
  const label = new Date().toISOString().slice(0, 10);
  let created = 0;
  let processed = 0;
  let cursor: string | undefined;
  const failures: Array<{ userId: string; error: string }> = [];

  // Page through the directory in small batches so one run never holds every
  // user in memory, while still reaching users past any single-page limit.
  for (;;) {
    const batch = await prisma.user.findMany({
      select: { id: true },
      orderBy: { id: "asc" },
      take: BACKUP_BATCH_SIZE,
      cursor: cursor ? { id: cursor } : undefined,
      skip: cursor ? 1 : undefined,
    });
    if (batch.length === 0) break;

    await Promise.all(
      batch.map(async (user) => {
        try {
          await createBackup(user.id, "scheduled", label);
          created += 1;
        } catch (error) {
          failures.push({
            userId: user.id,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }),
    );

    processed += batch.length;
    cursor = batch[batch.length - 1].id;
  }

  return NextResponse.json(
    {
      users: processed,
      totalUsers,
      created,
      failed: failures.length,
      failures,
    },
    { headers },
  );
}

export const GET = runScheduledBackups;
export const POST = runScheduledBackups;
