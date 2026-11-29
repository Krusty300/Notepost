"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  BookOpenIcon,
  EllipsisIcon,
  KeyboardIcon,
  LogOutIcon,
  SearchIcon,
  SettingsIcon,
  TagsIcon,
  Trash2Icon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { OVERLAY_SELECTOR } from "@/lib/overlay-guards";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";

const MENU_WIDTH = 248;
const MENU_MAX_HEIGHT = 360;

type NotesActionsMenuProps = {
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  onSignOut: () => void;
  triggerRef?: RefObject<HTMLButtonElement | null>;
};

/** Groups the secondary header actions behind one keyboard-friendly popover. */
export function NotesActionsMenu({
  onOpenPalette,
  onOpenShortcuts,
  onSignOut,
  triggerRef: externalTriggerRef,
}: NotesActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const internalTriggerRef = useRef<HTMLButtonElement>(null);
  const triggerRef = externalTriggerRef ?? internalTriggerRef;
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const { style } = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef,
    active: open,
    width: MENU_WIDTH,
    maxHeight: MENU_MAX_HEIGHT,
    align: "end",
    offset: 8,
  });

  const close = useCallback(() => setOpen(false), []);
  const closeAndReturnFocus = useCallback(() => {
    close();
    requestAnimationFrame(() =>
      triggerRef.current?.focus({ preventScroll: true }),
    );
  }, [close, triggerRef]);

  useBodyScrollLock(open);
  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      if (target instanceof Element && target.closest(OVERLAY_SELECTOR)) {
        return;
      }
      close();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [close, open, triggerRef]);

  function run(action: () => void) {
    close();
    action();
  }

  // Workspace pages share /notes with the intercepted note panel. A full
  // document navigation keeps routes such as /notes/tags from being mistaken
  // for a note ID by the panel slot on soft navigation.
  function navigateWorkspace(
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    close();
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

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="sm"
        aria-label="More actions"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="size-11 shrink-0 p-0 md:size-9"
        onClick={() => setOpen((current) => !current)}
      >
        <EllipsisIcon aria-hidden />
      </Button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <ScrollSlider
              as="div"
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="More actions"
              aria-modal="true"
              data-notes-actions-menu=""
              data-focus-trap=""
              className="note-preview-enter fixed z-[95] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl"
              style={style}
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Open command palette"
                aria-keyshortcuts="Control+K Meta+K"
                className="h-11 w-full justify-start px-3 text-sm"
                onClick={() => run(onOpenPalette)}
              >
                <SearchIcon aria-hidden />
                <span>Command palette</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Keyboard shortcuts"
                aria-keyshortcuts="?"
                className="h-11 w-full justify-start px-3 text-sm"
                onClick={() => run(onOpenShortcuts)}
              >
                <KeyboardIcon aria-hidden />
                <span>Shortcuts</span>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-11 w-full justify-start px-3 text-sm">
                <Link
                  href="/notes/tags"
                  aria-label="Manage tags"
                  onClick={(event) => navigateWorkspace(event, "/notes/tags")}
                >
                  <TagsIcon aria-hidden />
                  <span>Manage tags</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-11 w-full justify-start px-3 text-sm">
                <Link
                  href="/notes/notebooks"
                  aria-label="Manage notebooks"
                  onClick={(event) => navigateWorkspace(event, "/notes/notebooks")}
                >
                  <BookOpenIcon aria-hidden />
                  <span>Manage notebooks</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-11 w-full justify-start px-3 text-sm">
                <Link
                  href="/notes/trash"
                  aria-label="Trash"
                  onClick={(event) => navigateWorkspace(event, "/notes/trash")}
                >
                  <Trash2Icon aria-hidden />
                  <span>Trash</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-11 w-full justify-start px-3 text-sm">
                <Link href="/settings" aria-label="Settings" onClick={close}>
                  <SettingsIcon aria-hidden />
                  <span>Settings</span>
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Sign out"
                className="h-11 w-full justify-start px-3 text-sm"
                onClick={() => run(onSignOut)}
              >
                <LogOutIcon aria-hidden />
                <span>Sign out</span>
              </Button>
            </ScrollSlider>,
            document.body,
          )
        : null}
    </>
  );
}
