import {
  AlarmClockIcon,
  BellIcon,
  CalendarIcon,
  CheckIcon,
  FlagIcon,
  RepeatIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import {
  NOTE_KIND_LABELS,
  NOTE_KIND_PROPERTY_KEYS,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  formatDueLabel,
  effectiveRemindAt,
  formatTemporalLabel,
  isNoteComplete,
  isDueOverdue,
  isDueToday,
  readNoteProperties,
  recurrenceLabel,
  reminderUrgency,
  snoozeLabel,
  type NoteProperties,
} from "@/lib/note-properties";
import { cn } from "@/lib/utils";

type TaskPropertyBadgesProps = {
  tags: string[];
  /** Limits the number of badges; remaining properties become a `+N` hint. */
  max?: number;
  /** Keep the summary on one line for fixed-height cards. */
  nowrap?: boolean;
  /** Card-field preferences can hide temporal badges without losing the rest. */
  omit?: ReadonlyArray<"due" | "remind">;
  /** Detail-page badges open their field in the shared kind form. */
  interactive?: boolean;
  onSelect?: (key: string) => void;
  className?: string;
};

type TaskBadge = {
  key: string;
  visibleLabel: string;
  screenReaderLabel: string;
  icon?: ReactNode;
  variant?: "default" | "secondary" | "outline" | "destructive";
  className?: string;
  dataUrgency?: string;
};

const STATUS_DOT_CLASSES: Record<string, string> = {
  todo: "bg-muted-foreground",
  doing: "bg-[var(--surface-accent)]",
  done: "bg-emerald-600",
  canceled: "bg-destructive",
};

const URGENCY_LABELS: Record<string, string> = {
  completed: "Done",
  unscheduled: "No reminder date",
  overdue: "Overdue",
  soon: "Due soon",
  later: "Upcoming",
};

function buildBadges(properties: NoteProperties, now = new Date()): TaskBadge[] {
  if (properties.kind === "note") return [];

  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[properties.kind]);
  const kindLabel = NOTE_KIND_LABELS[properties.kind];
  const completed = isNoteComplete(properties);
  const urgency = reminderUrgency(properties, now);
  const badges: TaskBadge[] = [];

  const statusLabel = completed
    ? properties.kind === "reminder"
      ? "Done"
      : "Completed"
    : properties.status && allowed.has("status")
      ? TASK_STATUS_LABELS[properties.status]
      : kindLabel;

  badges.push({
    key: "kind",
    visibleLabel: statusLabel,
    screenReaderLabel: kindLabel,
    icon:
      completed && allowed.has("completed") ? (
        <CheckIcon aria-hidden />
      ) : properties.kind === "reminder" ? (
        <BellIcon aria-hidden />
      ) : (
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            properties.status
              ? STATUS_DOT_CLASSES[properties.status]
              : STATUS_DOT_CLASSES.todo,
          )}
        />
      ),
    variant: completed && allowed.has("completed") ? "secondary" : "outline",
    className:
      completed && allowed.has("completed")
        ? "text-surface-accent"
        : undefined,
  });

  if (allowed.has("priority") && properties.priority) {
    badges.push({
      key: "priority",
      visibleLabel: `${PRIORITY_LABELS[properties.priority]} priority`,
      screenReaderLabel: kindLabel,
      icon: <FlagIcon aria-hidden />,
      className:
        properties.priority === "high"
          ? "border-destructive/30 text-destructive"
          : undefined,
    });
  }

  if (allowed.has("due") && properties.due) {
    badges.push({
      key: "due",
      visibleLabel: `Due ${formatDueLabel(properties.due)}`,
      screenReaderLabel: kindLabel,
      icon: <CalendarIcon aria-hidden />,
      variant:
        !completed && isDueOverdue(properties.due)
          ? "destructive"
          : !completed && isDueToday(properties.due)
            ? "secondary"
            : "outline",
    });
  }

  if (allowed.has("remind") && properties.remindAt) {
    const isReminder = properties.kind === "reminder";
    const time = formatTemporalLabel(
      isReminder ? (effectiveRemindAt(properties) ?? properties.remindAt) : properties.remindAt,
    );
    badges.push({
      key: "remind",
      visibleLabel: isReminder ? `At ${time}` : `Reminder ${time}`,
      screenReaderLabel:
        isReminder && urgency !== "later" && urgency !== "unscheduled"
          ? `${kindLabel} · ${URGENCY_LABELS[urgency]}`
          : kindLabel,
      icon: <BellIcon aria-hidden />,
      variant:
        isReminder && urgency === "overdue"
          ? "destructive"
          : isReminder && urgency === "soon"
            ? "secondary"
            : undefined,
      dataUrgency: isReminder ? urgency : undefined,
    });
  }

  if (allowed.has("recur") && properties.recurrence) {
    badges.push({
      key: "recurrence",
      visibleLabel: `Repeats ${recurrenceLabel(properties.recurrence)}`,
      screenReaderLabel: kindLabel,
      icon: <RepeatIcon aria-hidden />,
    });
  }

  if (allowed.has("snooze") && properties.snooze) {
    badges.push({
      key: "snooze",
      visibleLabel: `Snoozed ${snoozeLabel(properties.snooze)}`,
      screenReaderLabel: kindLabel,
      icon: <AlarmClockIcon aria-hidden />,
    });
  }

  return badges;
}

/** Shared compact summary of a note's owned properties, never reserved tags. */
export function TaskPropertyBadges({
  tags,
  max,
  nowrap = false,
  omit,
  interactive = false,
  onSelect,
  className,
}: TaskPropertyBadgesProps) {
  const badges = buildBadges(readNoteProperties(tags)).filter(
    (badge) => !omit?.includes(badge.key as "due" | "remind"),
  );
  if (badges.length === 0) return null;

  const limit = max && max > 0 ? Math.min(max, badges.length) : badges.length;
  const shown = badges.slice(0, limit);
  const hidden = badges.length - shown.length;
  const fullLabel = badges.map((badge) => badge.visibleLabel).join(", ");

  return (
    <span
      data-task-summary=""
      title={fullLabel}
      className={cn(
        "flex min-w-0 items-center gap-1.5",
        nowrap ? "flex-nowrap overflow-hidden" : "flex-wrap",
        className,
      )}
    >
      {shown.map((badge, index) => {
        const badgeClass = cn(
          "max-w-full rounded-full text-[11px]",
          // Keep the leading status badge readable in fixed-height cards;
          // later badges may shrink so the hidden count stays visible.
          nowrap && (index === 0 ? "shrink-0" : "min-w-0 shrink"),
          interactive && onSelect && "hover:bg-muted hover:text-foreground",
          badge.className,
        );
        const inner = (
          <>
            <span className="sr-only">{badge.screenReaderLabel}: </span>
            {badge.icon}
            <span className="min-w-0 truncate">{badge.visibleLabel}</span>
          </>
        );

        if (interactive && onSelect) {
          return (
            <Badge
              key={badge.key}
              asChild
              data-urgency={badge.dataUrgency}
              variant={badge.variant ?? "outline"}
              className={badgeClass}
            >
              <button
                type="button"
                data-task-badge={badge.key}
                aria-label={`Edit ${badge.visibleLabel}`}
                title={`Edit ${badge.visibleLabel}`}
                onClick={() => onSelect(badge.key)}
              >
                {inner}
              </button>
            </Badge>
          );
        }

        return (
          <Badge
            key={badge.key}
            data-urgency={badge.dataUrgency}
            variant={badge.variant ?? "outline"}
            className={badgeClass}
          >
            {inner}
          </Badge>
        );
      })}
      {hidden > 0 && (
        <span
          className={cn(
            "text-[11px] text-muted-foreground",
            nowrap && "shrink-0",
          )}
        >
          +{hidden}
        </span>
      )}
    </span>
  );
}
