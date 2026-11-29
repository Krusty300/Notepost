import { NextResponse } from "next/server";

import {
  getOrphanImages,
  IMAGE_LIST_LIMIT,
  serializeImageMeta,
} from "@/lib/image-store";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  safeImageName,
} from "@/lib/images-shared";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [images, orphans] = await Promise.all([
    prisma.noteImage.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: IMAGE_LIST_LIMIT,
    }),
    getOrphanImages(user.id),
  ]);

  return NextResponse.json(
    {
      images: images.map(serializeImageMeta),
      orphanCount: orphans.length,
      orphanBytes: orphans.reduce((sum, image) => sum + image.size, 0),
      orphanIds: orphans.map((image) => image.id),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No image file was provided." }, { status: 400 });
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Use a PNG, JPEG, WebP, GIF, or AVIF image." },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "That image is empty." }, { status: 400 });
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Images must be 5 MB or smaller." },
      { status: 413 },
    );
  }

  const image = await prisma.noteImage.create({
    data: {
      name: safeImageName(file.name),
      mimeType: file.type,
      size: file.size,
      data: new Uint8Array(await file.arrayBuffer()),
      userId: user.id,
    },
  });

  return NextResponse.json(serializeImageMeta(image), { status: 201 });
}
