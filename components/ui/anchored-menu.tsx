"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { ScrollSlider } from "@/components/ui/scroll-slider";
import { useAnchoredPosition, type AnchorAlign } from "@/lib/use-anchored-position";
import { cn } from "@/lib/utils";

const MENU_ITEM_SELECTOR = [
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
].join(",");
const OUTSIDE_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");
const SCROLL_CLOSE_SETTLE_MS = 300;

type AnchoredMenuProps = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  label: string;
  onClose: () => void;
  onReturnFocus?: () => void;
  autoFocus?: boolean;
  width?: number;
  maxHeight?: number;
  align?: AnchorAlign;
  offset?: number;
  menuId?: string;
  surfaceDataAttribute?: string;
  focusKey?: string | number;
  className?: string;
  children: ReactNode;
};

/**
 * One portal surface for compact action menus. It keeps the panel inside the
 * visual viewport, turns it into a bottom sheet on phones, and implements the
 * roving-focus keyboard model expected of `role="menu"`.
 */
export function AnchoredMenu({
  open,
  anchorRef,
  label,
  onClose,
  onReturnFocus,
  autoFocus = true,
  width = 240,
  maxHeight = 420,
  align = "end",
  offset = 8,
  menuId,
  surfaceDataAttribute,
  focusKey,
  className,
  children,
}: AnchoredMenuProps) {
  const generatedId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const autoFocusedRef = useRef(false);
  const lastFocusKeyRef = useRef(focusKey);
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollCloseReady, setScrollCloseReady] = useState(false);
  const { ready, sheet, style } = useAnchoredPosition({
    anchorRef,
    panelRef,
    active: open,
    width,
    maxHeight,
    align,
    offset,
    preferSheet: true,
  });

  const getItems = useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return [];
    return Array.from(panel.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)).filter(
      (item) =>
        !item.hasAttribute("disabled") &&
        item.getAttribute("aria-disabled") !== "true",
    );
  }, []);

  const focusItem = useCallback(
    (index: number) => {
      const items = getItems();
      if (items.length === 0) return;
      const next = ((index % items.length) + items.length) % items.length;
      setActiveIndex(next);
      items.forEach((item, itemIndex) => {
        item.tabIndex = itemIndex === next ? 0 : -1;
      });
      items[next].focus({ preventScroll: true });
    },
    [getItems],
  );

  useEffect(() => {
    if (!open) {
      autoFocusedRef.current = false;
      return;
    }

    const items = getItems();
    if (items.length === 0) return;
    const bounded = Math.min(activeIndex, items.length - 1);
    items.forEach((item, index) => {
      item.tabIndex = index === bounded ? 0 : -1;
    });
  }, [activeIndex, children, getItems, open]);

  useEffect(() => {
    if (!open || !ready || !autoFocus || autoFocusedRef.current) return;
    autoFocusedRef.current = true;
    focusItem(activeIndex);
  }, [activeIndex, autoFocus, focusItem, open, ready]);

  useEffect(() => {
    if (
      !open ||
      focusKey === undefined ||
      lastFocusKeyRef.current === focusKey
    ) {
      return;
    }
    lastFocusKeyRef.current = focusKey;
    const frame = requestAnimationFrame(() => focusItem(0));
    return () => cancelAnimationFrame(frame);
  }, [focusKey, focusItem, open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onReturnFocus?.();
      onClose();
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose, onReturnFocus, open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        anchorRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      const focusableTarget =
        target instanceof Element && target.closest(OUTSIDE_FOCUSABLE_SELECTOR);
      const activeElement = document.activeElement;
      const focusInMenuOrAnchor =
        activeElement instanceof Node &&
        Boolean(
          panelRef.current?.contains(activeElement) ||
            anchorRef.current?.contains(activeElement),
        );
      const shouldReturnFocus =
        !focusableTarget &&
        (focusInMenuOrAnchor || activeElement === document.body);
      // Keep the trigger focused when the click lands on a non-focusable
      // element; otherwise the default action blurs it before focus returns.
      if (shouldReturnFocus) event.preventDefault();
      onClose();
      if (shouldReturnFocus) onReturnFocus?.();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [anchorRef, onClose, onReturnFocus, open]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(
      () => setScrollCloseReady(true),
      SCROLL_CLOSE_SETTLE_MS,
    );
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !scrollCloseReady) return;

    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;

      const shouldReturnFocus = panelRef.current?.contains(document.activeElement);
      onClose();
      if (shouldReturnFocus) onReturnFocus?.();
    };

    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, [onClose, onReturnFocus, open, scrollCloseReady]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = getItems();
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLElement);

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusItem(current < 0 ? 0 : current + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusItem(current < 0 ? items.length - 1 : current - 1);
        break;
      case "Home":
        event.preventDefault();
        focusItem(0);
        break;
      case "End":
        event.preventDefault();
        focusItem(items.length - 1);
        break;
      case "Tab":
        event.preventDefault();
        focusItem(current < 0 ? 0 : current + (event.shiftKey ? -1 : 1));
        break;
      default:
        break;
    }
  };

  if (!open || typeof document === "undefined") return null;

  const resolvedStyle: CSSProperties = sheet
    ? { ...style, top: undefined, bottom: 8 }
    : style;
  const dataAttributes: Record<string, string> = {};
  if (surfaceDataAttribute) dataAttributes[surfaceDataAttribute] = "";

  return createPortal(
    <ScrollSlider
      as="div"
      ref={panelRef}
      id={menuId ?? generatedId}
      role="menu"
      aria-label={label}
      aria-orientation="vertical"
      aria-busy={ready ? undefined : true}
      data-menu-surface=""
      data-sheet={sheet || undefined}
      data-scroll-close-ready={open && scrollCloseReady ? "true" : undefined}
      {...dataAttributes}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={cn(
        "note-preview-enter fixed z-[80] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover/95 p-1.5 text-popover-foreground shadow-2xl backdrop-blur-sm",
        sheet && "rounded-b-none border-x-0 border-b-0 pb-[calc(0.5rem+var(--safe-bottom))]",
        className,
      )}
      style={resolvedStyle}
    >
      {children}
    </ScrollSlider>,
    document.body,
  );
}
