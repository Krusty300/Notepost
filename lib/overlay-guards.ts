/**
 * Shared selectors for the transient surfaces layered over the notes list.
 *
 * Keeping one list avoids the "one popover closes, another stays open" races
 * that happen when Ctrl+K / ? / view chords fire while a card menu, preview,
 * picker, or header dialog is already active.
 */
const TRANSIENT_OVERLAY_SELECTOR = [
  "[data-task-form-popover]",
  "[data-reminder-form-popover]",
  "[data-note-kind-form-popover]",
  "[data-combobox-panel]",
  "[data-calendar-panel]",
  "[data-link-dialog]",
  "[data-note-preview]",
  "[data-note-detail-panel]",
  "[data-note-card-actions]",
  "[data-notes-actions-menu]",
  "[data-note-actions-menu]",
  "[data-note-properties-dialog]",
  "[data-share-panel]",
  "[data-shortcuts-dialog]",
  "[data-command-palette]",
  "[data-tag-manager]",
  "[data-organization-drawer]",
  "[data-note-history-dialog]",
  "[data-filter-menu]",
  "[data-view-switcher-panel]",
  "[role='alertdialog']",
].join(", ");

/** Surfaces that should suppress a global keyboard shortcut. */
export const SHORTCUT_OVERLAY_SELECTOR = TRANSIENT_OVERLAY_SELECTOR;

/** All modal/popover surfaces, including the live note editor. */
export const OVERLAY_SELECTOR = [
  TRANSIENT_OVERLAY_SELECTOR,
  "[data-note-editor][data-state='open']",
].join(", ");

export function hasOpenOverlay(root: ParentNode = document) {
  return Boolean(root.querySelector(OVERLAY_SELECTOR));
}

export function hasShortcutBlockingOverlay(root: ParentNode = document) {
  return Boolean(root.querySelector(SHORTCUT_OVERLAY_SELECTOR));
}

// Only one listbox/calendar picker may be open at a time. Without this, two
// capture-phase Escape handlers can race and close the wrong surface.
const PICKER_OPEN_EVENT = "notes:picker-open";

export type PickerToken = object;

export function announcePickerOpen(token: PickerToken, root: Document = document) {
  root.dispatchEvent(new CustomEvent(PICKER_OPEN_EVENT, { detail: { token } }));
}

export function onOtherPickerOpen(
  token: PickerToken,
  onOpen: () => void,
  root: Document = document,
) {
  const handle = (event: Event) => {
    const detail = (event as CustomEvent<{ token?: PickerToken }>).detail;
    if (detail?.token !== token) onOpen();
  };
  root.addEventListener(PICKER_OPEN_EVENT, handle);
  return () => root.removeEventListener(PICKER_OPEN_EVENT, handle);
}
