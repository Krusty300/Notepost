"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { BookOpenIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type OpenNoteButtonProps = Omit<ComponentProps<typeof Link>, "href"> & {
  noteId: string;
  label?: string;
  showIcon?: boolean;
};

/** Shared primary link/button used to open a note from previews and cards. */
export function OpenNoteButton({
  noteId,
  label = "Open full note",
  showIcon = true,
  className,
  children,
  ...props
}: OpenNoteButtonProps) {
  return (
    <Button asChild size="sm" className={cn("min-w-0 flex-1", className)}>
      <Link href={`/notes/${noteId}`} {...props}>
        {showIcon && (
          <BookOpenIcon className="size-3.5 shrink-0" aria-hidden />
        )}
        {children ?? label}
      </Link>
    </Button>
  );
}
