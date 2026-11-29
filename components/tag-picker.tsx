"use client";

import { useId, useMemo } from "react";
import { XIcon } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isReservedPropertyTag } from "@/lib/note-properties";
import { MAX_TAGS_PER_NOTE, parseTagInput, tagKey } from "@/lib/tag-manager";
import { cn } from "@/lib/utils";

type TagPickerProps = {
  /** Used as the visible label in the editor; becomes aria-label when compact. */
  label: string;
  value: string;
  onChange: (next: string) => void;
  /** Directory tag names. Reserved property tags are filtered out here. */
  availableTags: string[];
  id?: string;
  placeholder?: string;
  description?: string;
  max?: number;
  /** Editor mode adds chips and a quick-add combobox; bulk mode stays compact. */
  multiple?: boolean;
  onEnter?: () => void;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
};

/**
 * Shared tag field for the editor and bulk toolbar. The text input remains the
 * source of truth (comma separated) so drafts, templates, and bulk actions all
 * keep working; the extra controls just make directory tags easier to reuse.
 */
export function TagPicker({
  label,
  value,
  onChange,
  availableTags,
  id,
  placeholder = "work, ideas, reading",
  description,
  max = MAX_TAGS_PER_NOTE,
  multiple = false,
  onEnter,
  disabled = false,
  className,
  inputClassName,
}: TagPickerProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = `${fieldId}-help`;
  const selected = useMemo(() => parseTagInput(value).slice(0, max), [value, max]);
  const selectedKeys = useMemo(
    () => new Set(selected.map((tag) => tagKey(tag))),
    [selected],
  );

  const options = useMemo(
    () =>
      availableTags
        .filter((tag) => !isReservedPropertyTag(tag) && !selectedKeys.has(tagKey(tag)))
        .map((tag) => ({ value: tag, label: `#${tag}` })),
    [availableTags, selectedKeys],
  );

  function addTag(tag: string) {
    const nextTag = parseTagInput(tag)[0];
    if (!nextTag || selectedKeys.has(tagKey(nextTag))) return;
    onChange(parseTagInput([...selected, nextTag].join(", ")).slice(0, max).join(", "));
  }

  function removeTag(tag: string) {
    onChange(
      selected
        .filter((current) => tagKey(current) !== tagKey(tag))
        .join(", "),
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      {multiple ? (
        <Label htmlFor={fieldId}>{label}</Label>
      ) : null}
      <Input
        id={multiple ? fieldId : undefined}
        aria-label={multiple ? undefined : label}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onEnter) {
            event.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        aria-describedby={description ? helpId : undefined}
        className={cn(multiple && "min-h-11 md:min-h-0", inputClassName)}
      />

      {multiple ? (
        <>
          {selected.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Selected tag values">
              {selected.map((tag) => (
                <li key={tagKey(tag)}>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Remove tag ${tag}`}
                    onClick={() => removeTag(tag)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full border bg-muted px-2 text-xs text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                  >
                    #{tag}
                    <XIcon className="size-3" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {options.length > 0 && selected.length < max ? (
            <Combobox
              label="Quick add tag"
              placeholder="Add an existing tag..."
              options={options}
              value=""
              onValueChange={addTag}
              disabled={disabled}
              className="min-h-11 md:min-h-9"
            />
          ) : null}
        </>
      ) : null}

      {description ? (
        <p id={helpId} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
