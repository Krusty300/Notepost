import { z } from "zod";

import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  type BackupImage,
} from "@/lib/images-shared";
import {
  MAX_NOTEBOOKS,
  MAX_NOTEBOOK_NAME_LENGTH,
  normalizeNotebookName,
} from "@/lib/notes-shared";
import { noteSchema } from "@/lib/validations";

export const NOTES_BACKUP_VERSION = 3;
export const MAX_IMPORT_NOTES = 500;
export const MAX_IMPORT_IMAGES = 200;
export const MAX_IMPORT_IMAGE_BYTES = 100 * 1024 * 1024;

const isDateString = (value: string) => !Number.isNaN(Date.parse(value));

export const importedNoteSchema = noteSchema.omit({ notebookId: true }).extend({
  notebook: z.string().max(120).nullable().optional(),
  createdAt: z.string().refine(isDateString).optional(),
  updatedAt: z.string().refine(isDateString).optional(),
  deletedAt: z.string().refine(isDateString).nullable().optional(),
});

export const backupImageSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
  mimeType: z.string().refine((value) => ALLOWED_IMAGE_TYPES.has(value), {
    message: "Unsupported image type",
  }),
  size: z.number().int().positive().max(MAX_IMAGE_BYTES),
  data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/),
  createdAt: z.string().refine(isDateString).optional(),
});

export const notesBackupSchema = z.object({
  app: z.literal("notes").optional(),
  version: z.number().int().optional(),
  exportedAt: z.string().optional(),
  notes: z.array(importedNoteSchema).max(MAX_IMPORT_NOTES),
  notebooks: z.array(z.string().max(120)).max(MAX_NOTEBOOKS).default([]),
  images: z.array(backupImageSchema).max(MAX_IMPORT_IMAGES).optional(),
});

export type ImportedNote = z.infer<typeof importedNoteSchema>;
export type NotesBackup = z.infer<typeof notesBackupSchema> & {
  images?: BackupImage[];
};

export function parseNotesBackup(text: string): NotesBackup {
  let json: unknown;

  try {
    json = JSON.parse(text) as unknown;
  } catch {
    throw new Error("That file is not valid JSON.");
  }

  const candidate = Array.isArray(json) ? { notes: json } : json;
  const result = notesBackupSchema.safeParse(candidate);

  if (!result.success) {
    throw new Error("That JSON file is not a valid Notes backup.");
  }

  return result.data;
}

function parseFrontmatterValue(raw: string): unknown {
  const trimmed = raw.trim();

  if (!trimmed) return "";
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  if (/^[\["{]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      // Fall through and keep the raw text.
    }
  }

  return trimmed.replace(/^["'](.*)["']$/, "$1");
}

function normalizeTag(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const tag = value.replace(/^#/, "").trim().slice(0, 30);
  return tag || null;
}

function normalizeNotebook(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = normalizeNotebookName(value).slice(0, MAX_NOTEBOOK_NAME_LENGTH);
  return name || null;
}

export function parseMarkdownNote(fileName: string, text: string): ImportedNote {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const frontmatter: Record<string, unknown> = {};
  let bodyStart = 0;

  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");

    if (end > 0) {
      for (const line of lines.slice(1, end)) {
        const match = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
        if (match) frontmatter[match[1]] = parseFrontmatterValue(match[2]);
      }
      bodyStart = end + 1;
    }
  }

  const body = lines.slice(bodyStart).join("\n").replace(/^\n+/, "");
  const fallbackTitle =
    fileName
      .replace(/\.(md|markdown)$/i, "")
      .replace(/[-_]+/g, " ")
      .trim() || "Untitled note";

  const titleValue = frontmatter.title;
  const title =
    typeof titleValue === "string" && titleValue.trim()
      ? titleValue.trim()
      : fallbackTitle;

  const tagsValue = frontmatter.tags;
  const rawTags = Array.isArray(tagsValue)
    ? tagsValue
    : typeof tagsValue === "string"
      ? tagsValue.split(",")
      : [];

  const tags = Array.from(
    new Set(
      rawTags
        .map(normalizeTag)
        .filter((tag): tag is string => Boolean(tag)),
    ),
  ).slice(0, 10);

  const notebook = normalizeNotebook(frontmatter.notebook);

  const createdAt =
    typeof frontmatter.createdAt === "string" &&
    isDateString(frontmatter.createdAt)
      ? frontmatter.createdAt
      : undefined;
  const updatedAt =
    typeof frontmatter.updatedAt === "string" &&
    isDateString(frontmatter.updatedAt)
      ? frontmatter.updatedAt
      : undefined;
  const deletedAt =
    typeof frontmatter.deletedAt === "string" &&
    isDateString(frontmatter.deletedAt)
      ? frontmatter.deletedAt
      : frontmatter.deletedAt === null || frontmatter.deletedAt === "null"
        ? null
        : undefined;

  return {
    title: title.slice(0, 200),
    content: body.slice(0, 20_000),
    tags,
    pinned: frontmatter.pinned === true || frontmatter.pinned === "true",
    ...(notebook ? { notebook } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    ...(deletedAt !== undefined ? { deletedAt } : {}),
  };
}

export function noteToMarkdown(note: ImportedNote): string {
  const lines = [
    "---",
    `title: ${JSON.stringify(note.title)}`,
    `tags: ${JSON.stringify(note.tags)}`,
    `pinned: ${note.pinned}`,
  ];

  if (note.notebook) lines.push(`notebook: ${JSON.stringify(note.notebook)}`);
  if (note.createdAt) lines.push(`createdAt: ${JSON.stringify(note.createdAt)}`);
  if (note.updatedAt) lines.push(`updatedAt: ${JSON.stringify(note.updatedAt)}`);
  if (note.deletedAt) lines.push(`deletedAt: ${JSON.stringify(note.deletedAt)}`);

  lines.push("---", "", note.content.trimEnd(), "");
  return lines.join("\n");
}

const RESERVED_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  ...Array.from({ length: 9 }, (_, index) => `com${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `lpt${index + 1}`),
]);

export function markdownFileName(title: string, used: Set<string>): string {
  const base =
    title
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 60) || "untitled-note";

  const safeBase = RESERVED_NAMES.has(base) ? `note-${base}` : base;
  let name = safeBase;
  let counter = 2;

  while (used.has(name)) {
    name = `${safeBase}-${counter}`;
    counter += 1;
  }

  used.add(name);
  return `${name}.md`;
}
