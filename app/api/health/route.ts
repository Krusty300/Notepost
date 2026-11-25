import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store",
};

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;

    return Response.json(
      {
        status: "ok",
        database: "up",
        uptime: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      },
      { headers },
    );
  } catch (error) {
    console.error("Health check failed", error);

    return Response.json(
      {
        status: "error",
        database: "down",
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers },
    );
  }
}
