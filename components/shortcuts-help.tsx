"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { KeyboardIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const SHORTCUTS = [
  { keys: "Ctrl/Cmd + K", description: "Open the command palette" },
  { keys: "Ctrl/Cmd + S", description: "Save the note you are editing" },
  { keys: "V then L/B/C/T/K/R", description: "Switch List, Board, Calendar, Table, Tasks, or Reminders" },
  { keys: "V then S", description: "Save the current view" },
  { keys: "?", description: "Show this shortcut list" },
  { keys: "Esc", description: "Close the editor or an open popover" },
  { keys: "Tab", description: "Move through controls in an open popover" },
] as const;

export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  const close = () => setOpen(false);

  const closeAndReturnFocus = () => {
    triggerRef.current?.focus({ preventScroll: true });
    close();
  };

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "?" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }

      if (
        document.querySelector(
          "[data-note-preview], [data-note-card-actions], [data-shortcuts-dialog], [data-command-palette], [data-tag-manager], [data-note-history-dialog], [data-note-editor][data-state='open'], [data-view-switcher-panel]",
        )
      ) {
        return;
      }

      event.preventDefault();
      setOpen(true);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(416, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="sm"
        aria-label="Keyboard shortcuts"
        aria-keyshortcuts="?"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <KeyboardIcon aria-hidden />
        <span className="hidden sm:inline">Shortcuts</span>
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            data-shortcuts-dialog=""
            tabIndex={-1}
            className="note-preview-enter fixed z-[90] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-2xl"
            style={panelStyle}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id={headingId} className="font-sans text-base font-semibold">
                  Keyboard shortcuts
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Move faster without leaving the keyboard.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close keyboard shortcuts"
                onClick={closeAndReturnFocus}
                className="size-7"
              >
                <XIcon className="size-4" />
              </Button>
            </div>

            <dl className="mt-4 space-y-2">
              {SHORTCUTS.map((shortcut) => (
                <div
                  key={shortcut.keys}
                  className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 px-3 py-2 text-sm"
                >
                  <dt className="text-muted-foreground">{shortcut.description}</dt>
                  <dd className="shrink-0 font-sans text-xs font-medium">
                    {shortcut.keys}
                  </dd>
                </div>
              ))}
            </dl>
          </div>,
          document.body,
        )}
    </>
  );
}
