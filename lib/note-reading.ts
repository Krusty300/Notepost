/**
 * Local reading preferences for note detail pages.
 *
 * Values are keyed by user and note so focus mode and scroll memory never leak
 * between notes or between accounts on the same browser.
 */

const FOCUS_PREFIX = "notes-app:reader-focus:v1";
const SCROLL_PREFIX = "notes-app:reader-scroll:v1";
const FOCUS_CHANGE_EVENT = "notes:reader-focus-change";
const MAX_SCROLL = 100_000;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function focusKey(userId: string, noteId: string) {
  return `${FOCUS_PREFIX}:${userId}:${noteId}`;
}

function scrollKey(userId: string, noteId: string) {
  return `${SCROLL_PREFIX}:${userId}:${noteId}`;
}

export function readFocusMode(userId: string, noteId: string): boolean {
  try {
    return storage()?.getItem(focusKey(userId, noteId)) === "1";
  } catch {
    return false;
  }
}

export function writeFocusMode(
  userId: string,
  noteId: string,
  enabled: boolean,
) {
  try {
    storage()?.setItem(focusKey(userId, noteId), enabled ? "1" : "0");
  } catch {
    // Focus mode still works for this session when storage is unavailable.
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(FOCUS_CHANGE_EVENT));
  }
}

/** Lets useSyncExternalStore follow focus changes without an effect. */
export function subscribeToFocusMode(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(FOCUS_CHANGE_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(FOCUS_CHANGE_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function readNoteScroll(userId: string, noteId: string): number | null {
  try {
    const raw = storage()?.getItem(scrollKey(userId, noteId));
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.min(Math.round(value), MAX_SCROLL);
  } catch {
    return null;
  }
}

export function writeNoteScroll(
  userId: string,
  noteId: string,
  top: number,
) {
  if (!Number.isFinite(top) || top < 0) return;
  try {
    storage()?.setItem(
      scrollKey(userId, noteId),
      String(Math.min(Math.round(top), MAX_SCROLL)),
    );
  } catch {
    // Scroll memory is best-effort; the note itself is unaffected.
  }
}
