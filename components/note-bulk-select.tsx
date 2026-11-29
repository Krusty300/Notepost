"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type NoteBulkSelectProps = {
  title: string;
  checked: boolean;
  onToggle: () => void;
  className?: string;
};

/** Large-target bulk selection checkbox that works beside kind-specific controls. */
export function NoteBulkSelect({
  title,
  checked,
  onToggle,
  className,
}: NoteBulkSelectProps) {
  return (
    <label
      data-note-bulk-select=""
      className={cn(
        "grid size-11 shrink-0 cursor-pointer place-items-center",
        className,
      )}
    >
      <Checkbox
        aria-label={`Select ${title}`}
        checked={checked}
        onChange={onToggle}
        className="size-4"
      />
    </label>
  );
}
