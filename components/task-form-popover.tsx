"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

import { XIcon } from "lucide-react";

import { CheckboxRow } from "@/components/ui/checkbox";
import {
  Combobox,
  type ComboboxOption,
} from "@/components/ui/combobox";
import { DateTimeField } from "@/components/ui/date-time-field";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import {
  FIXED_RECURRENCES,
  NOTE_KIND_LABELS,
  advanceRecurrence,
  NOTE_KIND_PROPERTY_KEYS,
  PRIORITIES,
  PRIORITY_LABELS,
  SNOOZE_DURATIONS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  formatTemporalLabel,
  isNoteComplete,
  localDateTimeValue,
  readNoteProperties,
  recurrenceLabel,
  snoozeLabel,
  writeKindPropertyTags,
  type EditableNoteKind,
  type NotePropertyPatch,
  type Priority,
  type Recurrence,
  type SnoozeDuration,
  type TaskStatus,
} from "@/lib/note-properties";
import {
  moveOccurrence,
  nextOccurrence,
  skipOccurrence,
  snoozeWithHistory,
} from "@/lib/reminder-scheduling";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useFocusTrap } from "@/lib/use-focus-trap";

const TASK_FORM_WIDTH = 360;
const TASK_FORM_MAX_HEIGHT = 560;

export const STATUS_OPTIONS: ComboboxOption[] = [
  { value: "", label: "No status" },
  ...TASK_STATUSES.map((status) => ({
    value: status,
    label: TASK_STATUS_LABELS[status],
  })),
];

export const PRIORITY_OPTIONS: ComboboxOption[] = [
  { value: "", label: "No priority" },
  ...PRIORITIES.map((priority) => ({
    value: priority,
    label: PRIORITY_LABELS[priority],
  })),
];

export const RECURRENCE_OPTIONS: ComboboxOption[] = [
  { value: "", label: "Does not repeat" },
  ...FIXED_RECURRENCES.map((recurrence) => ({
    value: recurrence,
    label: recurrenceLabel(recurrence),
  })),
  { value: "custom", label: "Every N days" },
];

export const SNOOZE_OPTIONS: ComboboxOption[] = [
  { value: "", label: "Not snoozed" },
  ...SNOOZE_DURATIONS.map((duration) => ({
    value: duration,
    label: snoozeLabel(duration),
  })),
];

/** Fields that detail-page badges can open directly in the shared form. */
export type TaskPropertyField = "status" | "priority" | "due" | "remind";

type NoteKindFormPopoverProps = {
  anchorRef: RefObject<HTMLElement | null>;
  panelId: string;
  kind: EditableNoteKind;
  tags: string[];
  onChange: (nextTags: string[]) => void;
  disabled?: boolean;
  onClose: () => void;
  /** "portal" floats beside the trigger; "inline" flows inside its parent. */
  variant?: "portal" | "inline";
  /** When provided, control labels include the note title for accessibility. */
  noteTitle?: string;
};

/** One form shell; fields come from the kind registry. */
export function NoteKindFormPopover({
  anchorRef,
  panelId,
  kind,
  tags,
  onChange,
  disabled = false,
  onClose,
  variant = "portal",
  noteTitle,
}: NoteKindFormPopoverProps) {
  const baseId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const kindLabel = NOTE_KIND_LABELS[kind];
  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[kind]);
  const isPortal = variant === "portal";
  const labelSuffix = noteTitle ? ` for ${noteTitle}` : "";

  const { style } = useAnchoredPosition({
    anchorRef,
    panelRef,
    active: isPortal,
    width: TASK_FORM_WIDTH,
    maxHeight: TASK_FORM_MAX_HEIGHT,
    align: "end",
    offset: 8,
  });

  const closeAndReturnFocus = useCallback(() => {
    anchorRef.current?.focus({ preventScroll: true });
    onClose();
  }, [anchorRef, onClose]);

  const handleEscape = useCallback(() => {
    // A picker may still be moving focus into its panel; let it handle
    // Escape first so the whole form does not close unexpectedly.
    if (
      document.querySelector("[data-calendar-panel], [data-combobox-panel]")
    ) {
      return false;
    }
    closeAndReturnFocus();
  }, [closeAndReturnFocus]);

  useFocusTrap({
    ref: panelRef,
    active: true,
    autoFocus: true,
    onEscape: handleEscape,
  });

  useEffect(() => {
    if (!isPortal) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        panelRef.current?.contains(target) ||
        anchorRef.current?.contains(target) ||
        (target instanceof Element &&
          (target.closest("[data-combobox-panel]") ||
            target.closest("[data-calendar-panel]")))
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [anchorRef, isPortal, onClose]);

  const properties = readNoteProperties(tags);
  const intervalMatch = /^(\d{1,3})d$/.exec(properties.recurrence ?? "");
  const intervalDays = intervalMatch?.[1] ?? "";
  const fixedRecurrence = FIXED_RECURRENCES.find(
    (value) => value === properties.recurrence,
  );
  const completed = isNoteComplete(properties);
  const upcoming = nextOccurrence(properties);
  const [moveTarget, setMoveTarget] = useState<string | null>(null);
  const movedTo = moveTarget ?? upcoming?.value ?? localDateTimeValue();
  const exceptionCount =
    properties.skippedOccurrences.length + properties.movedOccurrences.length;

  function applyTags(next: string[]) {
    const unchanged =
      next.length === tags.length &&
      next.every((tag, index) => tag === tags[index]);
    if (!unchanged) onChange(next);
  }

  function applyPatch(patch: NotePropertyPatch) {
    applyTags(writeKindPropertyTags(tags, patch, kind));
  }

  function commitMove() {
    if (!upcoming || !movedTo || movedTo === upcoming.value) return;
    applyTags(moveOccurrence(tags, upcoming.value, movedTo));
    setMoveTarget(null);
  }

  const shell = (
    <ScrollSlider
      as="div"
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-label={`${kindLabel} form`}
      aria-modal={isPortal ? true : undefined}
      data-note-kind-form-popover=""
      data-note-kind-form=""
      data-task-form-popover={kind === "task" ? "" : undefined}
      data-task-form={kind === "task" ? "" : undefined}
      data-reminder-form-popover={kind === "reminder" ? "" : undefined}
      data-focus-trap=""
      tabIndex={-1}
      className={
        isPortal
          ? "note-preview-enter fixed z-[100] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover/95 text-popover-foreground shadow-2xl backdrop-blur-sm"
          : "note-preview-enter min-w-0 rounded-xl border border-border bg-background/60 p-3 text-foreground"
      }
      style={isPortal ? style : undefined}
    >
      <div
        className={
          isPortal
            ? "sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-popover/95 px-4 py-3 backdrop-blur"
            : "flex items-center justify-between gap-3 border-b pb-3"
        }
      >
        <div className="min-w-0">
          <h2 className="font-sans text-sm font-semibold">{kindLabel} form</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {kind === "task"
              ? "Status, dates, reminders, and recurrence."
              : "Reminder time, repeat, and snooze."}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 md:size-9"
          aria-label={`Close ${kindLabel} form`}
          onClick={closeAndReturnFocus}
        >
          <XIcon className="size-4" />
        </Button>
      </div>

      <div className={isPortal ? "space-y-4 p-4" : "space-y-4 pt-3"}>
        {(allowed.has("status") || allowed.has("priority")) && (
          <div className="grid gap-3">
            {allowed.has("status") && (
              <div data-task-property-field="status">
                <Field label="Status" htmlFor={`${baseId}-status`}>
                  <Combobox
                    id={`${baseId}-status`}
                    label={`Status${labelSuffix}`}
                    options={STATUS_OPTIONS}
                    value={properties.status ?? ""}
                    disabled={disabled}
                    onValueChange={(value) => {
                      const status = (value || null) as TaskStatus | null;
                      applyPatch({
                        status,
                        completedAt:
                          status === "done"
                            ? (properties.completedAt ?? localDateTimeValue())
                            : null,
                      });
                    }}
                  />
                </Field>
              </div>
            )}

            {allowed.has("priority") && (
              <div data-task-property-field="priority">
                <Field label="Priority" htmlFor={`${baseId}-priority`}>
                  <Combobox
                    id={`${baseId}-priority`}
                    label={`Priority${labelSuffix}`}
                    options={PRIORITY_OPTIONS}
                    value={properties.priority ?? ""}
                    disabled={disabled}
                    onValueChange={(value) =>
                      applyPatch({
                        priority: (value || null) as Priority | null,
                      })
                    }
                  />
                </Field>
              </div>
            )}
          </div>
        )}

        {allowed.has("due") && (
          <div data-task-property-field="due">
            <DateTimeField
              label="Due"
              dateLabel={`Due date${labelSuffix}`}
              timeLabel={`Due time${labelSuffix}`}
              id={`${baseId}-due`}
              value={properties.due?.value ?? null}
              disabled={disabled}
              onChange={(value) => applyPatch({ due: value })}
            />
          </div>
        )}

        {allowed.has("remind") && (
          <div data-task-property-field="remind">
            <DateTimeField
              label="Reminder"
              dateLabel={`Reminder date${labelSuffix}`}
              timeLabel={`Reminder time${labelSuffix}`}
              id={`${baseId}-remind`}
              value={properties.remindAt}
              disabled={disabled}
              onChange={(value) => applyPatch({ remindAt: value })}
            />
          </div>
        )}

        {allowed.has("recur") && (
          <div className="grid gap-3">
            <Field label="Repeat" htmlFor={`${baseId}-recurrence`}>
              <Combobox
                id={`${baseId}-recurrence`}
                label={`Repeat${labelSuffix}`}
                options={RECURRENCE_OPTIONS}
                value={fixedRecurrence ?? (intervalDays ? "custom" : "")}
                disabled={disabled}
                onValueChange={(value) => {
                  if (!value) {
                    applyPatch({ recurrence: null });
                  } else if (value === "custom") {
                    applyPatch({
                      recurrence: (intervalDays
                        ? `${intervalDays}d`
                        : "1d") as Recurrence,
                    });
                  } else {
                    applyPatch({ recurrence: value as Recurrence });
                  }
                }}
              />
            </Field>
            <Field label="Every N days" htmlFor={`${baseId}-interval`}>
              <Input
                id={`${baseId}-interval`}
                type="number"
                min={1}
                max={365}
                value={intervalDays}
                disabled={disabled}
                onChange={(event) => {
                  const raw = event.target.value.trim();
                  if (!raw) {
                    if (intervalDays) applyPatch({ recurrence: null });
                    return;
                  }
                  const days = Number(raw);
                  if (!Number.isInteger(days) || days < 1 || days > 365) return;
                  applyPatch({ recurrence: `${days}d` });
                }}
                className="h-11"
              />
            </Field>
          </div>
        )}

        {allowed.has("recur") && properties.recurrence && upcoming && (
          <div
            className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-3"
            data-task-property-field="exceptions"
          >
            <div>
              <p className="text-xs font-medium">
                Next occurrence: {formatTemporalLabel(upcoming.value)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Skip or move this one time without changing the repeat rule.
                {exceptionCount > 0 ? ` ${exceptionCount} exception(s) saved.` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                data-recurrence-skip=""
                onClick={() =>
                  applyTags(skipOccurrence(tags, upcoming.value))
                }
              >
                Skip this occurrence
              </Button>
              {exceptionCount > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  data-recurrence-clear-exceptions=""
                  onClick={() =>
                    applyPatch({ skipOccurrences: [], moveOccurrences: [] })
                  }
                >
                  Clear exceptions
                </Button>
              )}
            </div>
            <DateTimeField
              label="Move next occurrence"
              id={`${baseId}-move`}
              value={movedTo}
              disabled={disabled}
              onChange={setMoveTarget}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={disabled || movedTo === upcoming.value}
              data-recurrence-move=""
              onClick={commitMove}
            >
              Move this occurrence
            </Button>
          </div>
        )}

        {(allowed.has("snooze") || allowed.has("completed")) && (
          <div className="grid gap-3">
            {allowed.has("snooze") && (
              <Field label="Snooze" htmlFor={`${baseId}-snooze`}>
                <Combobox
                  id={`${baseId}-snooze`}
                  label={`Snooze${labelSuffix}`}
                  options={SNOOZE_OPTIONS}
                  value={properties.snooze ?? ""}
                  disabled={disabled}
                  onValueChange={(value) => {
                    if (!value) applyPatch({ snooze: null });
                    else applyTags(snoozeWithHistory(tags, value as SnoozeDuration));
                  }}
                />
              </Field>
            )}

            {allowed.has("completed") && (
              <CheckboxRow
                label={kind === "reminder" ? "Done" : "Completed"}
                checked={completed}
                disabled={disabled}
                onChange={(event) => {
                  const checked = event.target.checked;
                  const patch: NotePropertyPatch = {
                    completedAt: checked ? localDateTimeValue() : null,
                  };
                  if (kind === "reminder" && checked && properties.recurrence) {
                    const next = advanceRecurrence(properties);
                    if (next) {
                      patch.remindAt = next;
                      patch.snooze = null;
                    }
                  }
                  if (allowed.has("status")) {
                    if (checked) patch.status = "done";
                    else if (properties.status === "done") patch.status = "todo";
                  }
                  applyPatch(patch);
                }}
              />
            )}
          </div>
        )}
      </div>
    </ScrollSlider>
  );

  if (typeof document === "undefined") return null;
  return isPortal ? createPortal(shell, document.body) : shell;
}

/** Phase B task-form name kept for compatibility with existing imports. */
export function TaskFormPopover(
  props: Omit<NoteKindFormPopoverProps, "kind">,
) {
  return <NoteKindFormPopover kind="task" {...props} />;
}

type NotePropertyInspectorProps = {
  noteId: string;
  title: string;
  tags: string[];
  kind: EditableNoteKind;
  onPatchProperty: (patch: NotePropertyPatch) => void;
  disabled?: boolean;
  /** "inline" renders the form in-flow; "portal" floats beside the trigger. */
  variant?: "portal" | "inline";
  className?: string;
};

/**
 * Unified task/reminder property editor. Replaces scattered inline controls with
 * one kind-aware inspector that exposes the full property model.
 */
export function NotePropertyInspector({
  noteId,
  title,
  tags,
  kind,
  onPatchProperty,
  disabled = false,
  variant = "inline",
  className,
}: NotePropertyInspectorProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const kindLabel = NOTE_KIND_LABELS[kind];
  const kindNoun = kindLabel.toLowerCase();
  const actionLabel = open ? "Hide" : "Edit";
  const triggerLabel = `${actionLabel} ${kindNoun} properties`;

  const handleChange = useCallback(
    (nextTags: string[]) => {
      // Convert tag diff to a patch by writing through the kind-aware writer.
      // We compute the patch by reading before/after? Simpler: derive patch from
      // changed keys. But writeKindPropertyTags already did the work; we can
      // pass tags directly via a special path. Instead, compute a full patch.
      const before = readNoteProperties(tags);
      const after = readNoteProperties(nextTags);
      const patch: NotePropertyPatch = {};
      if (before.kind !== after.kind) patch.kind = after.kind;
      if (before.status !== after.status) patch.status = after.status;
      if (before.priority !== after.priority) patch.priority = after.priority;
      const beforeDue = before.due?.value ?? null;
      const afterDue = after.due?.value ?? null;
      if (beforeDue !== afterDue) patch.due = after.due?.value ?? null;
      if (before.remindAt !== after.remindAt) patch.remindAt = after.remindAt;
      if (before.recurrence !== after.recurrence) patch.recurrence = after.recurrence;
      if (before.completedAt !== after.completedAt)
        patch.completedAt = after.completedAt;
      if (before.snooze !== after.snooze) patch.snooze = after.snooze;
      if (
        JSON.stringify(before.skippedOccurrences) !==
        JSON.stringify(after.skippedOccurrences)
      ) {
        patch.skipOccurrences = after.skippedOccurrences;
      }
      if (
        JSON.stringify(before.movedOccurrences) !==
        JSON.stringify(after.movedOccurrences)
      ) {
        patch.moveOccurrences = after.movedOccurrences;
      }
      if (
        JSON.stringify(before.snoozeHistory) !==
        JSON.stringify(after.snoozeHistory)
      ) {
        patch.snoozeLog = after.snoozeHistory;
      }
      if (Object.keys(patch).length > 0) onPatchProperty(patch);
    },
    [onPatchProperty, tags],
  );

  return (
    <div
      data-note-property-inspector=""
      data-note-id={noteId}
      className={className}
    >
      <button
        ref={triggerRef}
        type="button"
        data-note-property-inspector-toggle=""
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`${triggerLabel} for ${title}`}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-input bg-background px-3 text-xs font-medium shadow-xs outline-none transition hover:bg-accent focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8"
      >
        {triggerLabel}
      </button>
      {open && (
        <NoteKindFormPopover
          anchorRef={triggerRef}
          panelId={panelId}
          kind={kind}
          tags={tags}
          onChange={handleChange}
          disabled={disabled}
          onClose={() => setOpen(false)}
          variant={variant}
          noteTitle={title}
        />
      )}
    </div>
  );
}
