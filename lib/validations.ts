import { z } from "zod";

import { isReservedPropertyTag } from "@/lib/note-properties";
import {
  MAX_NOTEBOOK_NAME_LENGTH,
  MAX_NOTE_CONTENT_LENGTH,
  SHARE_EXPIRIES,
  TAG_COLORS,
  normalizeNotebookName,
} from "@/lib/notes-shared";
import {
  MAX_TAG_LENGTH,
  normalizeTagValue,
} from "@/lib/tag-manager";

export const notebookNameSchema = z
  .string()
  .max(MAX_NOTEBOOK_NAME_LENGTH * 2)
  .transform(normalizeNotebookName)
  .refine((value) => value.length > 0, {
    message: "Notebook name is required",
  })
  .refine((value) => value.length <= MAX_NOTEBOOK_NAME_LENGTH, {
    message: `Notebook name must be ${MAX_NOTEBOOK_NAME_LENGTH} characters or fewer`,
  });

export const notebookIdSchema = z.string().trim().min(1).max(100);

const noteFields = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  content: z.string().max(MAX_NOTE_CONTENT_LENGTH),
  tags: z.array(z.string().trim().min(1).max(30)).max(10),
  pinned: z.boolean(),
  notebookId: notebookIdSchema.nullable(),
});

export const noteSchema = z.object({
  title: noteFields.shape.title,
  content: noteFields.shape.content.default(""),
  tags: noteFields.shape.tags.default([]),
  pinned: noteFields.shape.pinned.default(false),
  notebookId: noteFields.shape.notebookId.default(null),
});

// PATCH requests must only write fields the caller actually sent. Deriving this
// from `noteSchema.partial()` would reapply its defaults and clear note data.
export const noteUpdateSchema = noteFields
  .partial()
  .extend({
    /** Optimistic-concurrency guard for narrow edits such as checklists. */
    expectedUpdatedAt: z
      .string()
      .min(1)
      .max(40)
      .refine((value) => !Number.isNaN(Date.parse(value)), {
        message: "Invalid updatedAt timestamp",
      })
      .optional(),
  })
  .refine(
    (value) => Object.keys(value).some((key) => key !== "expectedUpdatedAt"),
    { message: "Nothing to update" },
  );

export type NoteInput = z.infer<typeof noteSchema>;

export const notebookCreateSchema = z.object({
  name: notebookNameSchema,
});

export const notebookUpdateSchema = z.object({
  name: notebookNameSchema,
});

export type NotebookInput = z.infer<typeof notebookCreateSchema>;

export const tagEditSchema = z
  .object({
    mode: z.enum(["rename", "merge"]),
    source: z.string().trim().max(60),
    target: z.string().trim().max(60),
  })
  .transform((value) => ({
    ...value,
    source: normalizeTagValue(value.source),
    target: normalizeTagValue(value.target),
  }))
  .refine(
    (value) =>
      value.source.length > 0 &&
      value.source.length <= MAX_TAG_LENGTH &&
      value.target.length > 0 &&
      value.target.length <= MAX_TAG_LENGTH,
    { message: "Tags must be between 1 and 30 characters" },
  )
  .refine(
    (value) =>
      !isReservedPropertyTag(value.source) &&
      !isReservedPropertyTag(value.target),
    { message: "Reserved note properties cannot be renamed or merged" },
  );

export type TagEditInput = z.infer<typeof tagEditSchema>;

export const tagNameSchema = z
  .string()
  .max(MAX_TAG_LENGTH * 2)
  .transform(normalizeTagValue)
  .refine((value) => value.length > 0, { message: "Tag name is required" })
  .refine((value) => value.length <= MAX_TAG_LENGTH, {
    message: `Tag name must be ${MAX_TAG_LENGTH} characters or fewer`,
  })
  .refine((value) => !isReservedPropertyTag(value), {
    message: "That name is reserved for note properties",
  });

export const tagColorSchema = z.enum(TAG_COLORS);
export const tagDescriptionSchema = z.string().trim().max(200);

export const tagCreateSchema = z.object({
  name: tagNameSchema,
  color: tagColorSchema.optional(),
  description: tagDescriptionSchema.optional(),
});

export const tagUpdateSchema = z
  .object({
    name: tagNameSchema.optional(),
    color: tagColorSchema.optional(),
    description: tagDescriptionSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Nothing to update",
  });

export const tagMergeSchema = z
  .object({
    sourceId: z.string().trim().min(1).max(100),
    targetId: z.string().trim().min(1).max(100),
  })
  .refine((value) => value.sourceId !== value.targetId, {
    message: "Choose two different tags",
  });

export type TagCreateInput = z.infer<typeof tagCreateSchema>;
export type TagUpdateInput = z.infer<typeof tagUpdateSchema>;

export const shareCreateSchema = z.object({
  expiresIn: z.enum(SHARE_EXPIRIES).default("never"),
});

export type ShareCreateInput = z.infer<typeof shareCreateSchema>;
