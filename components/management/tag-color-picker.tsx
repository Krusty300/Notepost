"use client";

import { useId } from "react";

import { TAG_COLOR_CLASSES } from "@/components/management/tag-color";
import {
  TAG_COLORS,
  TAG_COLOR_LABELS,
  type TagColor,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";

type TagColorPickerProps = {
  value: TagColor;
  onChange: (color: TagColor) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
};

/** Accessible swatch picker shared by the tag create and edit forms. */
export function TagColorPicker({
  value,
  onChange,
  disabled = false,
  label = "Color",
  description = "Optional. Adds a swatch to tag chips and lists.",
}: TagColorPickerProps) {
  const generatedId = useId();
  const groupName = `${generatedId}-tag-color`;
  const labelId = `${generatedId}-label`;
  const descriptionId = `${generatedId}-description`;

  return (
    <div className="space-y-1" data-tag-color-picker="">
      <p id={labelId} className="text-sm font-medium">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        className="flex flex-wrap gap-2"
      >
        {TAG_COLORS.map((color) => {
          const selected = color === value;

          return (
            <label
              key={color}
              className="relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full md:size-9"
            >
              <input
                type="radio"
                name={groupName}
                value={color}
                checked={selected}
                disabled={disabled}
                onChange={() => onChange(color)}
                className="peer absolute inset-0 z-10 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
              <span
                aria-hidden
                className={cn(
                  "grid size-full place-items-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
                  selected
                    ? "border-ring ring-2 ring-ring/30"
                    : "border-border hover:border-muted-foreground/60",
                )}
              >
                <span
                  className={cn(
                    "size-6 rounded-full border ring-1 ring-black/5",
                    TAG_COLOR_CLASSES[color],
                  )}
                />
              </span>
              <span className="sr-only">{TAG_COLOR_LABELS[color]}</span>
            </label>
          );
        })}
      </div>
      {description ? (
        <p id={descriptionId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
