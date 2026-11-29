"use client";

import type { MouseEventHandler } from "react";
import { EllipsisIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NoteActionsTriggerProps = {
  title: string;
  open: boolean;
  menuId?: string;
  className?: string;
  noteId?: string;
  onToggle: (anchor: HTMLButtonElement) => void;
};

/** The one three-dot control used by every card, row, and workspace view. */
export function NoteActionsTrigger({
  title,
  open,
  menuId,
  className,
  noteId,
  onToggle,
}: NoteActionsTriggerProps) {
  const handleClick: MouseEventHandler<HTMLButtonElement> = (event) => {
    event.stopPropagation();
    onToggle(event.currentTarget);
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      data-note-actions-trigger=""
      data-note-id={noteId}
      data-open={open || undefined}
      aria-label={`Show actions for ${title}`}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      onClick={handleClick}
      className={cn(
        "relative z-30 inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background/95 text-foreground opacity-100 shadow-sm backdrop-blur transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none md:size-8",
        open && "border-surface-accent/60 bg-surface-accent/10 text-surface-accent",
        className,
      )}
    >
      <EllipsisIcon className="size-4" aria-hidden />
    </Button>
  );
}
