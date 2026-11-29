"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { ChevronDownIcon, PinIcon } from "lucide-react";

import { NoteKindFormPopover, type TaskPropertyField } from "@/components/task-form-popover";
import { TaskPropertyBadges } from "@/components/task-property-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  type ComboboxOption,
} from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  NOTE_KINDS,
  NOTE_KIND_DESCRIPTIONS,
  NOTE_KIND_LABELS,
  isReservedPropertyTag,
  readNoteProperties,
  visibleTags,
  writeKindPropertyTags,
  type EditableNoteKind,
  type NoteKind,
} from "@/lib/note-properties";
import type { Note, Notebook } from "@/lib/notes-shared";
import {
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_NOTE,
  hasTag,
  parseTagInput,
} from "@/lib/tag-manager";
import { cn } from "@/lib/utils";

const KIND_OPTIONS: ComboboxOption[] = NOTE_KINDS.map((kind) => ({
  value: kind,
  label: NOTE_KIND_LABELS[kind],
  description: NOTE_KIND_DESCRIPTIONS[kind],
  keywords: [kind],
}));

export type NotePropertiesPatch = Partial<
  Pick<Note, "title" | "notebookId" | "tags" | "pinned">
>;

type NoteMetadata = Pick<Note, "id" | "title" | "tags" | "pinned" | "notebookId">;

type NotePropertiesPanelProps = {
  tags: string[];
  onChange: (patch: NotePropertiesPatch) => void;
  /** When supplied, the panel also edits title, notebook, tags, and pin state. */
  note?: NoteMetadata;
  notebooks?: Notebook[];
  disabled?: boolean;
  className?: string;
  /** Inline forms flow inside the panel; portal forms float beside the trigger. */
  formVariant?: "portal" | "inline";
  /** Opens the shared kind form focused on a badge's field in note detail. */
  initialField?: TaskPropertyField | null;
};

/** Replaces only ordinary tags so reserved property tags stay byte-for-byte. */
function withVisibleTags(tags: string[], visible: string[]) {
  const queue = [...visible];
  const result: string[] = [];

  for (const tag of tags) {
    if (isReservedPropertyTag(tag)) {
      result.push(tag);
      continue;
    }
    const next = queue.shift();
    if (next !== undefined) result.push(next);
  }

  for (const tag of queue) {
    if (!hasTag(result, tag)) result.push(tag);
  }

  return result;
}

export function NotePropertiesPanel({
  tags,
  onChange,
  note,
  notebooks,
  disabled = false,
  className,
  formVariant = "portal",
  initialField = null,
}: NotePropertiesPanelProps) {
  const properties = readNoteProperties(tags);
  const baseId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // A badge can open the form focused on one field. The caller keys the panel
  // by that field, so the initial value is enough and no sync effect is needed.
  const [formOpen, setFormOpen] = useState(
    Boolean(initialField && properties.kind !== "note"),
  );
  const titleSource = note?.title ?? "";
  const [titleEdit, setTitleEdit] = useState<{
    source: string;
    value: string;
    error: string | null;
  } | null>(null);
  const tagSource = useMemo(() => JSON.stringify(tags), [tags]);
  const [tagEdit, setTagEdit] = useState<{
    source: string;
    visible: string[];
    input: string;
    error: string | null;
  } | null>(null);
  const formId = `${baseId}-kind-form`;
  const kindId = `${baseId}-kind`;
  const titleId = `${baseId}-title`;
  const notebookId = `${baseId}-notebook`;
  const tagsId = `${baseId}-tags`;
  const editableKind: EditableNoteKind | null =
    properties.kind === "note" ? null : properties.kind;
  const reservedTags = useMemo(
    () => tags.filter(isReservedPropertyTag),
    [tags],
  );
  const notebookOptions = useMemo<ComboboxOption[]>(
    () =>
      (notebooks ?? []).map((notebook) => ({
        value: notebook.id,
        label: notebook.name,
        keywords: [notebook.name],
      })),
    [notebooks],
  );

  // Drafts are tied to the prop value they started from. When a save changes
  // the note, the draft falls away and the new prop becomes the source of
  // truth; unsaved edits survive unrelated parent renders in the meantime.
  const titleDraft =
    titleEdit?.source === titleSource ? titleEdit.value : titleSource;
  const titleError =
    titleEdit?.source === titleSource ? titleEdit.error : null;
  const visibleDraft =
    tagEdit?.source === tagSource ? tagEdit.visible : visibleTags(tags);
  const tagDraft = tagEdit?.source === tagSource ? tagEdit.input : "";
  const tagError = tagEdit?.source === tagSource ? tagEdit.error : null;

  useEffect(() => {
    if (!initialField || !formOpen || !editableKind) return;
    const frame = requestAnimationFrame(() => {
      const field = sectionRef.current?.querySelector(
        `[data-task-property-field="${initialField}"]`,
      );
      const focusable = field?.querySelector<HTMLElement>(
        "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])",
      );
      focusable?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [editableKind, formOpen, initialField]);

  const closeForm = useCallback(() => setFormOpen(false), []);

  function commitTitle() {
    if (!note) return;
    const title = titleDraft.trim();
    if (!title) {
      setTitleEdit({ source: titleSource, value: titleDraft, error: "Title is required" });
      return;
    }
    if (title.length > 200) {
      setTitleEdit({
        source: titleSource,
        value: titleDraft,
        error: "Title must be 200 characters or fewer",
      });
      return;
    }
    setTitleEdit({ source: titleSource, value: title, error: null });
    if (title !== note.title) onChange({ title });
  }

  function commitTags(next: string[], error: string | null = null) {
    const deduped: string[] = [];
    for (const tag of next) {
      if (!hasTag(deduped, tag)) deduped.push(tag);
    }
    setTagEdit({ source: tagSource, visible: deduped, input: "", error });
    if (!note) {
      onChange({ tags: withVisibleTags(tags, deduped) });
      return;
    }
    const nextTags = withVisibleTags(note.tags, deduped);
    if (
      nextTags.length !== note.tags.length ||
      nextTags.some((tag, index) => tag !== note.tags[index])
    ) {
      onChange({ tags: nextTags });
    }
  }

  function addTags() {
    const parsed = parseTagInput(tagDraft);
    if (!parsed.length) return;

    const tooLong = parsed.find((tag) => tag.length > MAX_TAG_LENGTH);
    if (tooLong) {
      setTagEdit({
        source: tagSource,
        visible: visibleDraft,
        input: tagDraft,
        error: `Tags must be ${MAX_TAG_LENGTH} characters or fewer`,
      });
      return;
    }

    const budget = Math.max(0, MAX_TAGS_PER_NOTE - reservedTags.length);
    const candidates: string[] = [];
    for (const tag of parsed) {
      if (!hasTag(visibleDraft, tag) && !hasTag(candidates, tag)) {
        candidates.push(tag);
      }
    }

    const overflowError =
      candidates.length > budget
        ? budget > 0
          ? `Only ${budget} more tag${budget === 1 ? "" : "s"} can be added.`
          : `A note can have at most ${MAX_TAGS_PER_NOTE} tags.`
        : null;

    const accepted = candidates.slice(0, budget);
    if (accepted.length) {
      commitTags([...visibleDraft, ...accepted], overflowError);
    } else if (overflowError) {
      setTagEdit({
        source: tagSource,
        visible: visibleDraft,
        input: "",
        error: overflowError,
      });
    }
  }

  function changeKind(nextKind: NoteKind) {
    const next = writeKindPropertyTags(
      tags,
      { kind: nextKind },
      nextKind,
      { stripDisallowed: true },
    );
    if (
      next.length !== tags.length ||
      next.some((tag, index) => tag !== tags[index])
    ) {
      onChange({ tags: next });
    }
    // Forms always open from their explicit trigger, even right after a kind change.
    setFormOpen(false);
  }

  return (
    <section
      ref={sectionRef}
      data-note-properties=""
      aria-labelledby={`${baseId}-heading`}
      className={cn(
        "@container space-y-3 rounded-xl border border-border/80 bg-background/50 p-3",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id={`${baseId}-heading`}
          className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          Properties
        </h3>
        {editableKind && (
          <button
            ref={triggerRef}
            type="button"
            data-task-form-toggle={editableKind === "task" ? "" : undefined}
            data-reminder-form-toggle={
              editableKind === "reminder" ? "" : undefined
            }
            data-note-kind-form-toggle=""
            aria-haspopup="dialog"
            aria-expanded={formOpen}
            aria-controls={formOpen ? formId : undefined}
            onClick={() => setFormOpen((open) => !open)}
            className="inline-flex min-h-11 min-w-[8.5rem] items-center justify-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-xs outline-none transition hover:bg-accent focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {formOpen
              ? `Close ${NOTE_KIND_LABELS[editableKind].toLowerCase()} form`
              : `Open ${NOTE_KIND_LABELS[editableKind].toLowerCase()} form`}
            <ChevronDownIcon
              className={cn(
                "size-3.5 transition-transform",
                formOpen && "rotate-180",
              )}
              aria-hidden
            />
          </button>
        )}
      </div>

      {formOpen && editableKind && (
        <NoteKindFormPopover
          anchorRef={triggerRef}
          panelId={formId}
          kind={editableKind}
          tags={tags}
          onChange={(nextTags) => onChange({ tags: nextTags })}
          disabled={disabled}
          onClose={closeForm}
          variant={formVariant}
        />
      )}

      {note && (
        <div className="space-y-3">
          <Field
            label="Title"
            htmlFor={titleId}
            description="Rename this note without opening the editor."
            error={titleError}
          >
            <Input
              id={titleId}
              value={titleDraft}
              maxLength={200}
              disabled={disabled}
              aria-invalid={Boolean(titleError)}
              onChange={(event) => {
                setTitleEdit({
                  source: titleSource,
                  value: event.target.value,
                  error: null,
                });
              }}
              onBlur={commitTitle}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitTitle();
                  event.currentTarget.blur();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  setTitleEdit(null);
                  event.currentTarget.blur();
                }
              }}
            />
          </Field>

          {notebooks && (
            <Field
              label="Notebook"
              htmlFor={notebookId}
              description="Move the note to another notebook or leave it unorganized."
            >
              <Combobox
                id={notebookId}
                label="Notebook"
                options={notebookOptions}
                value={note.notebookId ?? ""}
                placeholder="Unorganized"
                clearable
                clearLabel="No notebook"
                disabled={disabled}
                onValueChange={(value) =>
                  onChange({ notebookId: value || null })
                }
              />
            </Field>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={note.pinned ? "secondary" : "outline"}
              aria-pressed={note.pinned}
              disabled={disabled}
              onClick={() => onChange({ pinned: !note.pinned })}
            >
              <PinIcon aria-hidden />
              {note.pinned ? "Pinned" : "Pin note"}
            </Button>
            <span className="text-[11px] text-muted-foreground">
              Pin state is also available in the actions menu.
            </span>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-medium">Tags</p>
            {visibleDraft.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {visibleDraft.map((tag, index) => (
                  <Badge
                    key={`${tag}-${index}`}
                    variant="outline"
                    className="gap-1 rounded-full"
                  >
                    #{tag}
                    <button
                      type="button"
                      aria-label={`Remove tag ${tag}`}
                      title={`Remove ${tag}`}
                      disabled={disabled}
                      onClick={() =>
                        commitTags(visibleDraft.filter((_, item) => item !== index))
                      }
                      className="-mr-1 rounded-full px-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-[2px] focus-visible:ring-ring/50 disabled:opacity-50"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <Field htmlFor={tagsId} label="Add tags" error={tagError}>
              <div className="flex gap-2">
                <Input
                  id={tagsId}
                  value={tagDraft}
                  disabled={disabled || visibleDraft.length >= MAX_TAGS_PER_NOTE - reservedTags.length}
                  placeholder="Comma separated"
                  aria-invalid={Boolean(tagError)}
                  onChange={(event) => {
                    setTagEdit({
                      source: tagSource,
                      visible: visibleDraft,
                      input: event.target.value,
                      error: null,
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== ",") return;
                    event.preventDefault();
                    addTags();
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    disabled ||
                    !tagDraft.trim() ||
                    visibleDraft.length >= MAX_TAGS_PER_NOTE - reservedTags.length
                  }
                  onClick={addTags}
                >
                  Add
                </Button>
              </div>
            </Field>
            <p className="text-[11px] text-muted-foreground">
              {visibleDraft.length}/{MAX_TAGS_PER_NOTE - reservedTags.length} tags.
              Reserved properties stay read-only here.
            </p>
            {reservedTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">
                  Reserved:
                </span>
                {reservedTags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    title="Managed by the note kind form"
                    className="rounded-full text-[10px]"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="border-t border-border pt-2">
        <Field
          label="Kind"
          htmlFor={kindId}
          description={NOTE_KIND_DESCRIPTIONS[properties.kind]}
          className="max-w-full"
        >
          <Combobox
            id={kindId}
            label="Kind"
            options={KIND_OPTIONS}
            value={properties.kind}
            disabled={disabled}
            aria-describedby={`${kindId}-description`}
            onValueChange={(value) => changeKind(value as NoteKind)}
          />
        </Field>

        <TaskPropertyBadges tags={tags} max={3} className="mt-2" />
      </div>

      {!note && (
        <p className="text-[11px] text-muted-foreground">
          Reserved properties are edited in the kind form.
        </p>
      )}
    </section>
  );
}
