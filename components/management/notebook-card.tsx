"use client";

import { BookOpenIcon, PencilIcon, Trash2Icon } from "lucide-react";

import {
  ManagementCard,
  ManagementCardFooter,
  ManagementCardMeta,
} from "@/components/management/management-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatExactDate, type Notebook } from "@/lib/notes-shared";

type NotebookCardProps = {
  notebook: Notebook;
  busy: boolean;
  onRename: (notebook: Notebook) => void;
  onDelete: (notebook: Notebook) => void;
};

/** One notebook in the management grid. Action names stay notebook-specific. */
export function NotebookCard({
  notebook,
  busy,
  onRename,
  onDelete,
}: NotebookCardProps) {
  return (
    <ManagementCard data-notebook-row="">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground ring-1 ring-black/5"
        >
          <BookOpenIcon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{notebook.name}</h3>
        </div>
      </div>

      <ManagementCardMeta>
        <Badge variant="secondary" className="min-h-6">
          {notebook.noteCount} note{notebook.noteCount === 1 ? "" : "s"}
        </Badge>
        <span>Created {formatExactDate(notebook.createdAt)}</span>
      </ManagementCardMeta>

      <ManagementCardFooter className="mt-4">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          aria-label={`Rename notebook ${notebook.name}`}
          onClick={() => onRename(notebook)}
          className="min-h-11 md:min-h-0"
        >
          <PencilIcon aria-hidden />
          Rename
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          aria-label={`Delete notebook ${notebook.name}`}
          onClick={() => onDelete(notebook)}
          className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive md:min-h-0"
        >
          <Trash2Icon aria-hidden />
          Delete
        </Button>
      </ManagementCardFooter>
    </ManagementCard>
  );
}
