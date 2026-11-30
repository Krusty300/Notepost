import type { Note, Notebook, Tag } from "@/lib/notes-shared";

export type OrganizationRefreshDetail = {
  tags?: Tag[];
  notebooks?: Notebook[];
};

/**
 * Window events used by the intercepted note detail panel and live editor to
 * keep the notes workspace mounted behind them in sync without remounting the
 * current view.
 */
export const NOTE_UPDATED_EVENT = "notes:note-updated";
export const NOTE_DELETED_EVENT = "notes:note-deleted";
export const NOTES_REFRESH_EVENT = "notes:refresh";

export function dispatchNoteUpdated(note: Note) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NOTE_UPDATED_EVENT, { detail: note }));
}

export function dispatchNoteDeleted(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NOTE_DELETED_EVENT, { detail: id }));
}

/** Tags and notebooks can change many notes at once, so reload the workspace. */
export function dispatchNotesRefresh(detail: OrganizationRefreshDetail = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OrganizationRefreshDetail>(NOTES_REFRESH_EVENT, { detail }),
  );
}

export function readEventDetail<T>(event: Event): T | null {
  if (!(event instanceof CustomEvent)) return null;
  return (event.detail as T) ?? null;
}
