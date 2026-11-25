import { z } from "zod";

import { SHARE_EXPIRIES } from "@/lib/notes-shared";

const noteFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  content: z.string().max(20_000),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  pinned: z.boolean(),
});

export const noteSchema = z.object({
  title: noteFields.shape.title,
  content: noteFields.shape.content.default(""),
  tags: noteFields.shape.tags.default([]),
  pinned: noteFields.shape.pinned.default(false),
});

// PATCH requests must only write fields the caller actually sent. Deriving this
// from `noteSchema.partial()` would reapply its defaults and clear note data.
export const noteUpdateSchema = noteFields.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "Nothing to update" },
);

export type NoteInput = z.infer<typeof noteSchema>;

export const shareCreateSchema = z.object({
  expiresIn: z.enum(SHARE_EXPIRIES).default("never"),
});

export type ShareCreateInput = z.infer<typeof shareCreateSchema>;
