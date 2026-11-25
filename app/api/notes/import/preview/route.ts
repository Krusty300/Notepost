import { NextResponse } from "next/server";

import {
  IMPORT_CONFLICT_STRATEGIES,
  outcomeFromResolution,
  resolveImportNotes,
  type ImportPreviewResponse,
} from "@/lib/import-conflicts";
import {
  importRequestSchema,
  validateImportImages,
} from "@/lib/import-request";
import { getNoteTags } from "@/lib/notes-query";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = importRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import file", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { notes, images = [], mode } = parsed.data;
  const imageError = validateImportImages(images);

  if (imageError) {
    return NextResponse.json({ error: imageError }, { status: 413 });
  }

  const existing =
    mode === "replace"
      ? []
      : await queryLog("import.preview.existing", () =>
          prisma.note.findMany({
            where: { userId: user.id, deletedAt: null },
            select: { id: true, title: true },
          }),
        );

  const outcomes = Object.fromEntries(
    IMPORT_CONFLICT_STRATEGIES.map((strategy) => [
      strategy,
      outcomeFromResolution(resolveImportNotes(notes, existing, strategy)),
    ]),
  ) as ImportPreviewResponse["outcomes"];

  const response: ImportPreviewResponse = {
    total: notes.length,
    conflicts: resolveImportNotes(notes, existing, "skip").conflicts,
    imageCount: images.length,
    tags: await getNoteTags(user.id),
    outcomes,
  };

  return NextResponse.json(response, {
    headers: { "Cache-Control": "no-store" },
  });
}
