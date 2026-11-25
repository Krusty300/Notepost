import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

import { serverEnv } from "@/lib/env";

const adapter = new PrismaPg({
  connectionString: serverEnv.DATABASE_URL,
});

const globalForPrisma = global as unknown as {
  prisma?: PrismaClient;
};

const logQueries = process.env.LOG_ALL_QUERIES === "true";

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: logQueries
      ? [
          { emit: "event", level: "query" },
          { emit: "stdout", level: "warn" },
          { emit: "stdout", level: "error" },
        ]
      : [{ emit: "stdout", level: "warn" }, { emit: "stdout", level: "error" }],
  });

if (!globalForPrisma.prisma && logQueries) {
  // Prisma emits structured query events; keep the console quiet unless asked.
  (prisma as unknown as { $on: (event: string, cb: (event: unknown) => void) => void }).$on(
    "query",
    (event: unknown) => {
      const query = event as { query?: string; duration?: number };
      const duration = query.duration ?? 0;
      const sql = (query.query ?? "").replace(/\s+/g, " ").slice(0, 180);
      console.log(`[prisma] ${duration.toFixed(1)}ms ${sql}`);
    },
  );
}

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
