"use client";

import { PencilIcon, Trash2Icon, WorkflowIcon } from "lucide-react";

import {
  ManagementCard,
  ManagementCardFooter,
  ManagementCardMeta,
} from "@/components/management/management-card";
import { TAG_COLOR_CLASSES } from "@/components/management/tag-color";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatExactDate, type Tag } from "@/lib/notes-shared";

type TagCardProps = {
  tag: Tag;
  busy: boolean;
  onEdit: (tag: Tag) => void;
  onMerge: (tag: Tag) => void;
  onDelete: (tag: Tag) => void;
};

/** One tag in the management grid. Action names stay tag-specific for AT. */
export function TagCard({ tag, busy, onEdit, onMerge, onDelete }: TagCardProps) {
  return (
    <ManagementCard data-tag-row="">
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className={`mt-0.5 size-10 shrink-0 rounded-lg ring-1 ring-black/5 ${TAG_COLOR_CLASSES[tag.color ?? "none"]}`}
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">#{tag.name}</h3>
          {tag.description ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {tag.description}
            </p>
          ) : null}
        </div>
      </div>

      <ManagementCardMeta>
        <Badge variant="secondary" className="min-h-6">
          {tag.noteCount} note{tag.noteCount === 1 ? "" : "s"}
        </Badge>
        <span>Created {formatExactDate(tag.createdAt)}</span>
      </ManagementCardMeta>

      <ManagementCardFooter className="mt-4">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          aria-label={`Edit tag ${tag.name}`}
          onClick={() => onEdit(tag)}
          className="min-h-11 md:min-h-0"
        >
          <PencilIcon aria-hidden />
          Edit
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || tag.noteCount === 0}
          aria-label={`Merge tag ${tag.name}`}
          onClick={() => onMerge(tag)}
          className="min-h-11 md:min-h-0"
        >
          <WorkflowIcon aria-hidden />
          Merge
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          aria-label={`Delete tag ${tag.name}`}
          onClick={() => onDelete(tag)}
          className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive md:min-h-0"
        >
          <Trash2Icon aria-hidden />
          Delete
        </Button>
      </ManagementCardFooter>
    </ManagementCard>
  );
}
