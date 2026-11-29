"use client";

import type {
  FocusEventHandler,
  MouseEventHandler,
  PointerEventHandler,
  ReactNode,
} from "react";
import Link from "next/link";

import type { Note } from "@/lib/notes-shared";
import { cn } from "@/lib/utils";

export type NotePreviewLinkHandlers = {
  onHover: (note: Note, anchor: HTMLElement) => void;
  onFocus: (note: Note, anchor: HTMLElement) => void;
  onClose: () => void;
  onNavigate: () => void;
};

type NoteTitleLinkProps = {
  note: Note;
  preview?: NotePreviewLinkHandlers;
  children: ReactNode;
  className?: string;
  title?: string;
};

/** Title link that opens the shared hover/focus preview when handlers exist. */
export function NoteTitleLink({
  note,
  preview,
  children,
  className,
  title,
}: NoteTitleLinkProps) {
  const handlePointerEnter: PointerEventHandler<HTMLAnchorElement> = (event) => {
    if (event.pointerType === "mouse") {
      preview?.onHover(note, event.currentTarget);
    }
  };

  const handlePointerLeave: PointerEventHandler<HTMLAnchorElement> = (
    event,
  ) => {
    if (event.pointerType === "mouse") preview?.onClose();
  };

  const handleFocus: FocusEventHandler<HTMLAnchorElement> = (event) => {
    preview?.onFocus(note, event.currentTarget);
  };

  const handleBlur: FocusEventHandler<HTMLAnchorElement> = () => {
    preview?.onClose();
  };

  const handleClick: MouseEventHandler<HTMLAnchorElement> = () => {
    preview?.onNavigate();
  };

  return (
    <Link
      href={`/notes/${note.id}`}
      title={title}
      className={cn(
        "hover:text-surface-accent focus-visible:underline",
        className,
      )}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
    >
      {children}
    </Link>
  );
}
