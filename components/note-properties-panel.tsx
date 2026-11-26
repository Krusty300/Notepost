"use client";

import { useId, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FIXED_RECURRENCES,
  PRIORITIES,
  SNOOZE_DURATIONS,
  TASK_STATUSES,
  formatDueLabel,
  localDateTimeValue,
  readNoteProperties,
  writePropertyTags,
  type NotePropertyPatch,
  type Priority,
  type Recurrence,
  type SnoozeDuration,
  type TaskStatus,
} from "@/lib/note-properties";
import { cn } from "@/lib/utils";

type NotePropertiesPanelProps = {
  tags: string[];
  onChange: (nextTags: string[]) => void;
  disabled?: boolean;
  className?: string;
};

const selectClass =
  "h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60";

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  canceled: "Canceled",
};

const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const RECURRENCE_LABELS: Record<(typeof FIXED_RECURRENCES)[number], string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const SNOOZE_LABELS: Record<SnoozeDuration, string> = {
  "15m": "15 minutes",
  "1h": "1 hour",
  "1d": "1 day",
};

function temporalParts(value: string | null) {
  if (!value) return { date: "", time: "" };
  const [date, time] = value.split("T");
  return { date, time: time ?? "" };
}

function Field({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

export function NotePropertiesPanel({
  tags,
  onChange,
  disabled = false,
  className,
}: NotePropertiesPanelProps) {
  const properties = readNoteProperties(tags);
  const baseId = useId();
  const dueParts = temporalParts(properties.due?.value ?? null);
  const remindParts = temporalParts(properties.remindAt);
  const intervalMatch = /^(\d{1,3})d$/.exec(properties.recurrence ?? "");
  const intervalDays = intervalMatch?.[1] ?? "";
  const fixedRecurrence = FIXED_RECURRENCES.find(
    (value) => value === properties.recurrence,
  );

  function applyPatch(patch: NotePropertyPatch) {
    const next = writePropertyTags(tags, patch);
    const unchanged =
      next.length === tags.length && next.every((tag, index) => tag === tags[index]);
    if (!unchanged) onChange(next);
  }

  function setTemporal(
    key: "due" | "remindAt",
    date: string,
    time: string,
  ) {
    const value = date ? (time ? `${date}T${time}` : date) : null;
    applyPatch(key === "due" ? { due: value } : { remindAt: value });
  }

  function setDueDate(date: string) {
    setTemporal("due", date, dueParts.time);
  }

  function setDueTime(time: string) {
    setTemporal("due", dueParts.date, time);
  }

  function setRemindDate(date: string) {
    setTemporal("remindAt", date, remindParts.time);
  }

  function setRemindTime(time: string) {
    setTemporal("remindAt", remindParts.date, time);
  }

  const dueLabel = formatDueLabel(properties.due);

  return (
    <section
      data-note-properties=""
      aria-labelledby={`${baseId}-heading`}
      className={cn(
        "space-y-3 rounded-xl border border-border/80 bg-background/50 p-3",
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
        {dueLabel && (
          <span className="rounded-full border bg-card px-2 py-0.5 text-[10px] text-muted-foreground">
            Due {dueLabel}
          </span>
        )}
      </div>

      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={properties.kind === "task"}
          disabled={disabled}
          onChange={(event) =>
            applyPatch({ kind: event.target.checked ? "task" : null })
          }
          className="size-5 accent-[var(--surface-accent)]"
        />
        Task
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Status" htmlFor={`${baseId}-status`}>
          <select
            id={`${baseId}-status`}
            value={properties.status ?? ""}
            disabled={disabled}
            onChange={(event) =>
              applyPatch({
                status: (event.target.value || null) as TaskStatus | null,
              })
            }
            className={selectClass}
          >
            <option value="">No status</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Priority" htmlFor={`${baseId}-priority`}>
          <select
            id={`${baseId}-priority`}
            value={properties.priority ?? ""}
            disabled={disabled}
            onChange={(event) =>
              applyPatch({
                priority: (event.target.value || null) as Priority | null,
              })
            }
            className={selectClass}
          >
            <option value="">No priority</option>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Due date" htmlFor={`${baseId}-due-date`}>
          <Input
            id={`${baseId}-due-date`}
            type="date"
            value={dueParts.date}
            disabled={disabled}
            onChange={(event) => setDueDate(event.target.value)}
            className="h-11"
          />
        </Field>
        <Field label="Due time" htmlFor={`${baseId}-due-time`}>
          <Input
            id={`${baseId}-due-time`}
            type="time"
            value={dueParts.time}
            disabled={disabled || !dueParts.date}
            onChange={(event) => setDueTime(event.target.value)}
            className="h-11"
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Reminder date" htmlFor={`${baseId}-remind-date`}>
          <Input
            id={`${baseId}-remind-date`}
            type="date"
            value={remindParts.date}
            disabled={disabled}
            onChange={(event) => setRemindDate(event.target.value)}
            className="h-11"
          />
        </Field>
        <Field label="Reminder time" htmlFor={`${baseId}-remind-time`}>
          <Input
            id={`${baseId}-remind-time`}
            type="time"
            value={remindParts.time}
            disabled={disabled || !remindParts.date}
            onChange={(event) => setRemindTime(event.target.value)}
            className="h-11"
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Repeat" htmlFor={`${baseId}-recurrence`}>
          <select
            id={`${baseId}-recurrence`}
            value={fixedRecurrence ?? (intervalDays ? "custom" : "")}
            disabled={disabled}
            onChange={(event) => {
              const value = event.target.value;
              if (!value) {
                applyPatch({ recurrence: null });
              } else if (value === "custom") {
                const fallback = intervalDays ? (`${intervalDays}d` as Recurrence) : "1d";
                applyPatch({ recurrence: fallback });
              } else {
                applyPatch({ recurrence: value as Recurrence });
              }
            }}
            className={selectClass}
          >
            <option value="">Does not repeat</option>
            {FIXED_RECURRENCES.map((recurrence) => (
              <option key={recurrence} value={recurrence}>
                {RECURRENCE_LABELS[recurrence]}
              </option>
            ))}
            <option value="custom">Every N days</option>
          </select>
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

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Snooze" htmlFor={`${baseId}-snooze`}>
          <select
            id={`${baseId}-snooze`}
            value={properties.snooze ?? ""}
            disabled={disabled}
            onChange={(event) =>
              applyPatch({
                snooze: (event.target.value || null) as SnoozeDuration | null,
              })
            }
            className={selectClass}
          >
            <option value="">Not snoozed</option>
            {SNOOZE_DURATIONS.map((duration) => (
              <option key={duration} value={duration}>
                {SNOOZE_LABELS[duration]}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex min-h-11 items-end gap-3 pb-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(properties.completedAt)}
            disabled={disabled}
            onChange={(event) =>
              applyPatch({
                completedAt: event.target.checked ? localDateTimeValue() : null,
              })
            }
            className="mb-1 size-5 accent-[var(--surface-accent)]"
          />
          Completed
        </label>
      </div>
    </section>
  );
}
