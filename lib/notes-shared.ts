export const NOTE_PAGE_SIZE = 12;
export const NOTES_DRAFT_KEY = "notes-app:draft";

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

  return new Date(value).toLocaleDateString();
}

export const NOTE_SORTS = ["pinned", "updated", "created", "title"] as const;

export type NoteSort = (typeof NOTE_SORTS)[number];

export type Note = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NotesPageResponse = {
  notes: Note[];
  nextCursor: string | null;
  tags: string[];
};

export const BULK_ACTIONS = [
  "pin",
  "unpin",
  "addTag",
  "removeTag",
  "delete",
] as const;

export type BulkAction = (typeof BULK_ACTIONS)[number];

export type BulkNotesResponse = {
  notes: Note[];
  tags: string[];
};
