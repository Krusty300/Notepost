"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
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
}: NoteKindFormPopoverProps) {
  const baseId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const kindLabel = NOTE_KIND_LABELS[kind];
  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[kind]);
  const isPortal = variant === "portal";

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

  function applyPatch(patch: NotePropertyPatch) {
    const next = writeKindPropertyTags(tags, patch, kind);
    const unchanged =
      next.length === tags.length &&
      next.every((tag, index) => tag === tags[index]);
    if (!unchanged) onChange(next);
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
                    label="Status"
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
                    label="Priority"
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
                label="Repeat"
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

        {(allowed.has("snooze") || allowed.has("completed")) && (
          <div className="grid gap-3">
            {allowed.has("snooze") && (
              <Field label="Snooze" htmlFor={`${baseId}-snooze`}>
                <Combobox
                  id={`${baseId}-snooze`}
                  label="Snooze"
                  options={SNOOZE_OPTIONS}
                  value={properties.snooze ?? ""}
                  disabled={disabled}
                  onValueChange={(value) =>
                    applyPatch({
                      snooze: (value || null) as SnoozeDuration | null,
                    })
                  }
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
