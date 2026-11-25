import { NextResponse } from "next/server";

import { deleteOrphanImages, getOrphanImages } from "@/lib/image-store";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orphans = await getOrphanImages(user.id);

  return NextResponse.json(
    {
      count: orphans.length,
      bytes: orphans.reduce((sum, image) => sum + image.size, 0),
    },
    { headers },
  );
}

export async function POST() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await deleteOrphanImages(user.id);
  return NextResponse.json(result, { headers });
}
