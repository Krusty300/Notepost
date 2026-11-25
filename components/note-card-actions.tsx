"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEventHandler,
  type PointerEventHandler,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  BookOpenIcon,
  PencilIcon,
  PinIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Note } from "@/lib/notes-shared";
import { cn } from "@/lib/utils";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const ACTIONS_WIDTH = 216;
const VIEWPORT_MARGIN = 12;

type Position = {
  top: number;
  left: number;
  width: number;
};

type NoteCardActionsProps = {
  note: Note;
  anchor: HTMLElement | null;
  onClose: () => void;
  onCancelClose: () => void;
  onEdit: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onDelete: (note: Note) => void;
  autoFocus?: boolean;
  onReturnFocus?: () => void;
};

export function NoteCardActions({
  note,
  anchor,
  onClose,
  onCancelClose,
  onEdit,
  onTogglePin,
  onDelete,
  autoFocus = false,
  onReturnFocus,
}: NoteCardActionsProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const viewport = useVisualViewport();

  const closeAndReturnFocus = useCallback(() => {
    onClose();
    onReturnFocus?.();
  }, [onClose, onReturnFocus]);

  useFocusTrap({
    ref: panelRef,
    active: true,
    autoFocus,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (!anchor || !panelRef.current) return;

    const anchorRect = anchor.getBoundingClientRect();
    const panelRect = panelRef.current.getBoundingClientRect();
    const viewportWidth = viewport.width || document.documentElement.clientWidth;
    const viewportHeight =
      viewport.height || document.documentElement.clientHeight;
    const width = Math.min(ACTIONS_WIDTH, Math.max(180, viewportWidth - 24));

    let left = anchorRect.right - width;
    left = Math.min(
      Math.max(left, VIEWPORT_MARGIN),
      Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN),
    );

    let top = anchorRect.bottom - panelRect.height - 12;
    if (top < VIEWPORT_MARGIN) top = anchorRect.top + 12;
    top = Math.min(
      Math.max(top, VIEWPORT_MARGIN),
      Math.max(
        VIEWPORT_MARGIN,
        viewportHeight - Math.min(panelRect.height, viewportHeight - 24) - VIEWPORT_MARGIN,
      ),
    );

    setPosition({
      top: viewport.offsetTop + top,
      left: viewport.offsetLeft + left,
      width,
    });
  }, [anchor, note, viewport]);

  useEffect(() => {
    if (!autoFocus || !position || !panelRef.current) return;

    const firstAction = panelRef.current.querySelector<HTMLElement>(
      'a[href], button:not([disabled])',
    );
    firstAction?.focus({ preventScroll: true });
  }, [autoFocus, position]);

  useEffect(() => {
    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener("scroll", handleScroll, true);

    return () => {
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  const style: CSSProperties = {
    position: "fixed",
    top: position?.top ?? 0,
    left: position?.left ?? 0,
    width: position?.width ?? ACTIONS_WIDTH,
    // Keep the panel focusable while it is being positioned; visibility:hidden
    // makes browsers silently ignore focus() calls from the focus trap.
    opacity: position ? 1 : 0,
    pointerEvents: position ? "auto" : "none",
  };

  const handlePointerEnter: PointerEventHandler<HTMLDivElement> = (event) => {
    if (event.pointerType === "mouse") onCancelClose();
  };
  const handlePointerLeave: PointerEventHandler<HTMLDivElement> = (event) => {
    if (event.pointerType === "mouse") onClose();
  };
  const handleFocusCapture: FocusEventHandler<HTMLDivElement> = () => {
    onCancelClose();
  };

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Actions for ${note.title || "Untitled note"}`}
      data-note-card-actions=""
      tabIndex={-1}
      className="note-preview-enter fixed z-[80] rounded-2xl border border-border bg-popover/95 p-1.5 text-popover-foreground shadow-xl backdrop-blur-sm"
      style={style}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocusCapture}
    >
      <div className="flex flex-col gap-0.5">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="h-8 justify-start px-2 text-xs"
          onClick={onClose}
        >
          <Link href={`/notes/${note.id}`}>
            <BookOpenIcon className="size-3.5" aria-hidden />
            View full note
          </Link>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 justify-start px-2 text-xs"
          onClick={() => {
            onClose();
            onEdit(note);
          }}
        >
          <PencilIcon className="size-3.5" aria-hidden />
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            "h-8 justify-start px-2 text-xs",
            note.pinned && "text-surface-accent",
          )}
          aria-pressed={note.pinned}
          onClick={() => {
            onClose();
            onTogglePin(note);
          }}
        >
          <PinIcon className="size-3.5" aria-hidden />
          {note.pinned ? "Unpin" : "Pin"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 justify-start px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => {
            onClose();
            onDelete(note);
          }}
        >
          <Trash2Icon className="size-3.5" aria-hidden />
          Delete
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 justify-start px-2 text-xs text-muted-foreground"
          onClick={closeAndReturnFocus}
        >
          <XIcon className="size-3.5" aria-hidden />
          Close
        </Button>
      </div>
    </div>,
    document.body,
  );
}
