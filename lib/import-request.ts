import { z } from "zod";

import { IMPORT_CONFLICT_STRATEGIES } from "@/lib/import-conflicts";
import {
  backupImageSchema,
  MAX_IMPORT_IMAGE_BYTES,
  MAX_IMPORT_IMAGES,
  MAX_IMPORT_NOTES,
  importedNoteSchema,
} from "@/lib/notes-files";
import { MAX_IMAGE_BYTES, type BackupImage } from "@/lib/images-shared";
import { MAX_NOTEBOOKS } from "@/lib/notes-shared";

export const importRequestSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  conflictStrategy: z.enum([...IMPORT_CONFLICT_STRATEGIES]).default("skip"),
  notebooks: z.array(z.string().max(120)).max(MAX_NOTEBOOKS).default([]),
  notes: z.array(importedNoteSchema).min(1).max(MAX_IMPORT_NOTES),
  images: z.array(backupImageSchema).max(MAX_IMPORT_IMAGES).optional(),
});

export function validateImportImages(images: BackupImage[]): string | null {
  const decodedSizes = images.map(
    (image) => Buffer.from(image.data, "base64").byteLength,
  );

  if (decodedSizes.some((bytes) => bytes > MAX_IMAGE_BYTES)) {
    return "An imported image exceeds the 5 MB limit.";
  }

  const total = decodedSizes.reduce((sum, bytes) => sum + bytes, 0);
  if (total > MAX_IMPORT_IMAGE_BYTES) {
    return "The imported images are too large (100 MB limit).";
  }

  return null;
}
