import type { MouseEvent } from "react";

/**
 * /notes/trash and /settings share the workspace shell with the intercepted
 * /notes/[id] panel. Follow these links with a document navigation so a soft
 * navigation cannot be mistaken for a note ID, while preserving modified clicks.
 */
export function followWorkspaceLink(
  event: MouseEvent<HTMLAnchorElement>,
  href: string,
) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  event.preventDefault();
  window.location.assign(href);
}
