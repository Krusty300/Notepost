/** Shared bearer-token guard for scheduled routes. */

import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { serverEnv } from "@/lib/env";

export const CRON_HEADERS = { "Cache-Control": "no-store" };

export function isAuthorizedCronRequest(request: Request) {
  const secret = serverEnv.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/** Returns an error response when the request may not run, otherwise `null`. */
export function cronGuard(
  request: Request,
  subject: string,
): NextResponse | null {
  if (!serverEnv.CRON_SECRET) {
    return NextResponse.json(
      { error: `${subject} are not configured` },
      { status: 503, headers: CRON_HEADERS },
    );
  }

  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: CRON_HEADERS },
    );
  }

  return null;
}
