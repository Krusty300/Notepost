import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { createBackup } from "@/lib/backups";
import { serverEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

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

  const users = await prisma.user.findMany({ select: { id: true } });
  const label = new Date().toISOString().slice(0, 10);
  let created = 0;
  const failures: Array<{ userId: string; error: string }> = [];

  for (const user of users) {
    try {
      await createBackup(user.id, "scheduled", label);
      created += 1;
    } catch (error) {
      failures.push({
        userId: user.id,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return NextResponse.json(
    { users: users.length, created, failed: failures.length, failures },
    { headers },
  );
}

export const GET = runScheduledBackups;
export const POST = runScheduledBackups;
