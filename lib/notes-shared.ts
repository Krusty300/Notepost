export const NOTE_PAGE_SIZE = 12;
export const NOTES_DRAFT_KEY = "notes-app:draft";

export const UNORGANIZED_NOTEBOOK = "unorganized";
export const ALL_NOTEBOOKS = "all";
export const MAX_NOTEBOOK_NAME_LENGTH = 60;
export const MAX_NOTEBOOKS = 100;
export const MAX_NOTE_CONTENT_LENGTH = 20_000;

export function normalizeNotebookName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function notebookFilterValue(notebookId: string | null | undefined) {
  return notebookId || UNORGANIZED_NOTEBOOK;
}

export function isUnorganizedFilter(value: string) {
  return value === UNORGANIZED_NOTEBOOK;
}

export const SHARE_EXPIRIES = ["never", "1d", "7d", "30d"] as const;
export type ShareExpiry = (typeof SHARE_EXPIRIES)[number];

export const SHARE_EXPIRY_LABELS: Record<ShareExpiry, string> = {
  never: "Never",
  "1d": "1 day",
  "7d": "7 days",
  "30d": "30 days",
};

export function notePreviewHref(id: string) {
  return `/notes/${id}/preview`;
}

export function noteShareHref(id: string, token: string) {
  return `${notePreviewHref(id)}?token=${encodeURIComponent(token)}`;
}

export function countWords(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

const EXACT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

/**
 * Locale-independent timestamp text so server and client renders match during
 * hydration. Times are shown in UTC because stored timestamps are UTC.
 */
export function formatExactDate(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "unknown date";
  return EXACT_DATE_FORMATTER.format(date);
}

export function formatRelativeDate(value: string) {
  const timestamp = new Date(value).getTime();

  if (Number.isNaN(timestamp)) return "unknown date";

  const minutes = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));

  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;

  return formatExactDate(value);
}

export const NOTE_SORTS = ["pinned", "updated", "created", "title"] as const;

export type NoteSort = (typeof NOTE_SORTS)[number];

export type Notebook = {
  id: string;
  name: string;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
};

export const TAG_COLORS = [
  "none",
  "slate",
  "blue",
  "green",
  "amber",
  "rose",
  "violet",
] as const;

export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_COLOR_LABELS: Record<TagColor, string> = {
  none: "No color",
  slate: "Slate",
  blue: "Blue",
  green: "Green",
  amber: "Amber",
  rose: "Rose",
  violet: "Violet",
};

/** A tag directory entry. Note membership still lives on `Note.tags`. */
export type Tag = {
  id: string;
  name: string;
  nameKey: string;
  color: TagColor | null;
  description: string | null;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
};

export type TagsResponse = {
  tags: Tag[];
};

export type TagMutationResponse = TagsResponse & {
  tag: Tag;
  updated: number;
};

export type TagMergeResponse = TagsResponse & {
  updated: number;
};

export type Note = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  notebookId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
};

export type NotesPageResponse = {
  notes: Note[];
  nextCursor: string | null;
  tags: string[];
  notebooks: Notebook[];
};

export type NotebooksResponse = {
  notebooks: Notebook[];
};

export type NotebookMutationResponse = NotebooksResponse & {
  notebook: Notebook;
};

export const REVISION_LIMIT = 30;
export const REVISION_RETENTION_DAYS = 30;
export const TRASH_PAGE_SIZE = 100;
export const SCHEDULED_BACKUP_LIMIT = 12;
export const BACKUP_LIMIT = 30;

export type NoteRevision = {
  id: string;
  noteId: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
};

export type RevisionsResponse = {
  revisions: NoteRevision[];
  limit: number;
  retentionDays: number;
};

export type BackupMeta = {
  id: string;
  source: "manual" | "scheduled";
  label: string | null;
  size: number;
  notes: number;
  images: number;
  createdAt: string;
};

export type BackupsResponse = {
  backups: BackupMeta[];
  cronConfigured: boolean;
  scheduledLimit: number;
};

export const BULK_ACTIONS = [
  "pin",
  "unpin",
  "addTag",
  "removeTag",
  "setKind",
  "moveToNotebook",
  "delete",
] as const;

export type BulkAction = (typeof BULK_ACTIONS)[number];

export type BulkNotesResponse = {
  notes: Note[];
  tags: string[];
  notebooks: Notebook[];
};

export type TagEditResponse = {
  tags: string[];
  updated: number;
  activeUpdated: number;
  trashedUpdated: number;
};
