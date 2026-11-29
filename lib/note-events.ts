import type { Note } from "@/lib/notes-shared";

/**
 * Window events used by the intercepted note detail panel to keep the notes
 * workspace mounted behind it in sync without remounting the current view.
 */
export const NOTE_UPDATED_EVENT = "notes:note-updated";
export const NOTE_DELETED_EVENT = "notes:note-deleted";
export const NOTE_OPEN_DRAFT_EVENT = "notes:open-draft";

export function dispatchNoteUpdated(note: Note) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NOTE_UPDATED_EVENT, { detail: note }));
}

export function dispatchNoteDeleted(id: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NOTE_DELETED_EVENT, { detail: id }));
}

export function dispatchOpenDraft() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NOTE_OPEN_DRAFT_EVENT));
}

export function readEventDetail<T>(event: Event): T | null {
  if (!(event instanceof CustomEvent)) return null;
  return (event.detail as T) ?? null;
}
