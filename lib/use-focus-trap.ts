"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";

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
  /** Fields that should take focus instead of the first focusable element. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Return false to leave the event for another (inner) picker to handle. */
  onEscape?: () => boolean | void;
};

/**
 * Traps are activated in open order. The most recently opened trap owns
 * keyboard events, so nested inline forms and portaled pickers behave the same.
 */
const activationStack: HTMLElement[] = [];

function getFocusable(container: HTMLElement) {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => element.getClientRects().length > 0);
}

export function useFocusTrap({
  ref,
  active,
  autoFocus = false,
  initialFocusRef,
  onEscape,
}: FocusTrapOptions) {
  // Keep the latest handler without re-running the trap. Re-running it would
  // re-capture previouslyFocused and can move focus while a menu is opening.
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useLayoutEffect(() => {
    const container = ref.current;
    if (!active || !container) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (!activationStack.includes(container)) activationStack.push(container);

    if (autoFocus) {
      if (!container.hasAttribute("tabindex")) container.tabIndex = -1;
      (
        initialFocusRef?.current ??
        getFocusable(container)[0] ??
        container
      ).focus({ preventScroll: true });
    }

    function handleKeyDown(event: KeyboardEvent) {
      // Only the topmost active trap handles keys. This avoids relying on
      // where focus happens to be while a picker is opening.
      if (activationStack[activationStack.length - 1] !== container!) return;

      // Portaled pickers can be outside this container. Let a nested surface
      // handle its own keys instead of pulling focus back into the parent.
      const activeElement = document.activeElement;
      const nestedTrap =
        activeElement instanceof Element
          ? activeElement.closest("[data-focus-trap]")
          : null;
      if (nestedTrap && nestedTrap !== container!) return;

      if (event.key === "Escape" && onEscapeRef.current) {
        const handled = onEscapeRef.current();
        if (handled !== false) {
          event.preventDefault();
          // Prevent parent traps and global shortcut listeners from acting on
          // the same key press.
          event.stopImmediatePropagation();
        }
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
      const index = activationStack.indexOf(container);
      if (index >= 0) activationStack.splice(index, 1);

      if (
        autoFocus &&
        container.contains(document.activeElement) &&
        previouslyFocused?.isConnected
      ) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [ref, active, autoFocus, initialFocusRef]);
}
