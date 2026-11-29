import { z } from "zod";

import type {
  BulkNotesResponse,
  Note,
  NotesPageResponse,
  Notebook,
} from "@/lib/notes-shared";

export const noteResponseSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  tags: z.array(z.string()),
  pinned: z.boolean(),
  notebookId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable().optional(),
}) satisfies z.ZodType<Note>;

const notebookResponseSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  noteCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Notebook>;

export const notesPageResponseSchema = z.object({
  notes: z.array(noteResponseSchema),
  nextCursor: z.string().nullable(),
  tags: z.array(z.string()),
  notebooks: z.array(notebookResponseSchema),
}) satisfies z.ZodType<NotesPageResponse>;

export const bulkNotesResponseSchema = z.object({
  notes: z.array(noteResponseSchema),
  tags: z.array(z.string()),
  notebooks: z.array(notebookResponseSchema),
}) satisfies z.ZodType<BulkNotesResponse>;

export const shareResponseSchema = z.object({
  active: z.boolean(),
  expiresAt: z.string().nullable(),
});

/**
 * Validates JSON before it can enter optimistic React state. A malformed or
 * truncated API response is treated as a failed request instead of being
 * trusted because TypeScript said the cast was safe.
 */
export async function readApiJson<T>(
  response: Response,
  schema: z.ZodType<T>,
  fallbackMessage: string,
): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    throw new Error(fallbackMessage);
  }

  return parsed.data;
}

/** Reads an API `{ error }` body without trusting its shape. */
export async function readApiError(
  response: Response,
  fallback: string,
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof (body as { error?: unknown }).error === "string"
  ) {
    const message = (body as { error: string }).error;
    if (message.trim()) return message;
  }

  return fallback;
}
