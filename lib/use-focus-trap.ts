"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

type FocusTrapOptions = {
  ref: RefObject<HTMLElement | null>;
  active: boolean;
  autoFocus?: boolean;
  onEscape?: () => void;
};

function getFocusable(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0,
  );
}

export function useFocusTrap({
  ref,
  active,
  autoFocus = false,
  onEscape,
}: FocusTrapOptions) {
  useEffect(() => {
    const container = ref.current;
    if (!active || !container) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (autoFocus) {
      if (!container.hasAttribute("tabindex")) container.tabIndex = -1;
      (getFocusable(container)[0] ?? container).focus({ preventScroll: true });
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && onEscape) {
        event.preventDefault();
        event.stopPropagation();
        onEscape();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = getFocusable(container!);
      const current = document.activeElement;

      if (focusable.length === 0) {
        event.preventDefault();
        if (!container!.hasAttribute("tabindex")) container!.tabIndex = -1;
        container!.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!container!.contains(current)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);

      if (
        autoFocus &&
        container.contains(document.activeElement) &&
        previouslyFocused?.isConnected
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [ref, active, autoFocus, onEscape]);
}
