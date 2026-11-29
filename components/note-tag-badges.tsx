import { Badge } from "@/components/ui/badge";
import { visibleTags } from "@/lib/note-properties";
import { cn } from "@/lib/utils";

type NoteTagBadgesProps = {
  tags: string[];
  max?: number;
  nowrap?: boolean;
  className?: string;
  badgeClassName?: string;
};

/** Ordinary tag chips. Reserved property tags are handled by TaskPropertyBadges. */
export function NoteTagBadges({
  tags,
  max,
  nowrap = false,
  className,
  badgeClassName,
}: NoteTagBadgesProps) {
  const displayTags = visibleTags(tags);
  const limit = max && max > 0 ? Math.min(max, displayTags.length) : displayTags.length;
  const shown = displayTags.slice(0, limit);
  const hidden = displayTags.slice(limit);

  if (displayTags.length === 0) return null;

  return (
    <span
      data-note-tags=""
      title={displayTags.map((tag) => `#${tag}`).join(", ")}
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        nowrap ? "flex-nowrap overflow-hidden" : "flex-wrap",
        className,
      )}
    >
      {shown.map((tag) => (
        <Badge
          key={tag}
          data-note-tag=""
          variant="outline"
          title={`#${tag}`}
          className={cn(
            "min-w-0 max-w-full shrink rounded-full text-[11px]",
            badgeClassName,
          )}
        >
          <span data-note-tag-text="" className="truncate">
            #{tag}
          </span>
        </Badge>
      ))}
      {hidden.length > 0 ? (
        <span
          data-note-tag-more=""
          className="shrink-0 text-[11px] text-muted-foreground"
          title={hidden.map((tag) => `#${tag}`).join(", ")}
        >
          +{hidden.length}
          <span className="sr-only">
            {" "}
            more tags: {hidden.map((tag) => `#${tag}`).join(", ")}
          </span>
        </span>
      ) : null}
    </span>
  );
}
