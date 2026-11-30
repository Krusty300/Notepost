import {
  NOTE_KIND_PROPERTY_KEYS,
  NOTE_KIND_LABELS,
  NOTE_PROPERTY_KEYS,
  resolveNoteKind,
  type NoteKind,
  type NotePropertyKey,
} from "@/lib/note-kinds";
import {
  decodeOccurrence,
  encodeOccurrence,
} from "@/lib/occurrence-codes";
import { MAX_TAG_LENGTH, MAX_TAGS_PER_NOTE } from "@/lib/tag-manager";

export {
  NOTE_KINDS,
  NOTE_KIND_LABELS,
  NOTE_KIND_DESCRIPTIONS,
  NOTE_KIND_PROPERTY_KEYS,
  NOTE_KIND_TYPE_VALUES,
  NOTE_PROPERTY_KEYS,
  allowsNoteProperty,
  isNotePropertyKey,
  noteKindTag,
  noteKindFromTag,
  noteKindFromTypeValue,
  resolveNoteKind,
  type EditableNoteKind,
  type NoteKind,
  type NotePropertyKey,
} from "@/lib/note-kinds";

export const TASK_STATUSES = ["todo", "doing", "done", "canceled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const FIXED_RECURRENCES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Recurrence = (typeof FIXED_RECURRENCES)[number] | `${number}d`;

export const SNOOZE_DURATIONS = [
  "5m",
  "15m",
  "30m",
  "1h",
  "3h",
  "1d",
  "1w",
] as const;
export type SnoozeDuration = (typeof SNOOZE_DURATIONS)[number];

export const MAX_SNOOZE_HISTORY = 4;
export const MAX_RECURRENCE_EXCEPTIONS = 4;

export const PROPERTY_KEYS = NOTE_PROPERTY_KEYS;
export type PropertyKey = NotePropertyKey;

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  canceled: "Canceled",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export type DueProperty = {
  value: string;
  allDay: boolean;
};

export type SnoozeLog = {
  duration: SnoozeDuration;
  /** When the snooze was applied, not when the reminder will fire. */
  at: string;
};

export type MovedOccurrence = {
  from: string;
  to: string;
};

export type NoteProperties = {
  kind: NoteKind;
  status: TaskStatus | null;
  priority: Priority | null;
  due: DueProperty | null;
  remindAt: string | null;
  recurrence: Recurrence | null;
  completedAt: string | null;
  snooze: SnoozeDuration | null;
  /** Oldest-to-newest list of one-off skips. */
  skippedOccurrences: string[];
  /** Oldest-to-newest list of one-off moves. */
  movedOccurrences: MovedOccurrence[];
  /** Oldest-to-newest snooze audit trail shown on the detail page. */
  snoozeHistory: SnoozeLog[];
  /** Every reserved tag, including values the parser did not recognize. */
  reservedTags: string[];
};

export type NotePropertyPatch = {
  kind?: NoteKind | null;
  status?: TaskStatus | null;
  priority?: Priority | null;
  due?: DueProperty | string | null;
  remindAt?: string | null;
  recurrence?: Recurrence | null;
  completedAt?: string | null;
  snooze?: SnoozeDuration | null;
  skipOccurrences?: string[] | null;
  moveOccurrences?: MovedOccurrence[] | null;
  snoozeLog?: SnoozeLog[] | null;
};

type ParsedPropertyTag = {
  key: PropertyKey;
  value: string;
};

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TEMPORAL_PATTERN = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/;
const INTERVAL_PATTERN = /^(\d{1,3})d$/;

function hasOwn(values: readonly string[], value: string) {
  return values.some((entry) => entry === value);
}

function isValidCalendarDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false;

  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Normalizes `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`; returns null for invalid values. */
export function normalizeTemporalValue(value: string): string | null {
  const match = TEMPORAL_PATTERN.exec(value.trim());
  if (!match || !isValidCalendarDate(match[1])) return null;

  if (match[2] === undefined || match[3] === undefined) {
    return match[1];
  }

  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 23 || minutes > 59) return null;

  return `${match[1]}T${match[2]}:${match[3]}`;
}

function normalizeRecurrence(value: string): Recurrence | null {
  if (hasOwn(FIXED_RECURRENCES, value)) {
    return value as (typeof FIXED_RECURRENCES)[number];
  }

  const match = INTERVAL_PATTERN.exec(value);
  if (!match) return null;

  const days = Number(match[1]);
  if (days < 1 || days > 365) return null;

  return `${days}d`;
}

export function parsePropertyTag(tag: string): ParsedPropertyTag | null {
  const normalized = tag.trim();
  const separator = normalized.indexOf("/");
  if (separator <= 0) return null;

  const key = normalized.slice(0, separator).toLocaleLowerCase();
  if (!hasOwn(PROPERTY_KEYS, key)) return null;

  return {
    key: key as PropertyKey,
    value: normalized.slice(separator + 1).trim(),
  };
}

export function isReservedPropertyTag(tag: string) {
  return parsePropertyTag(tag) !== null;
}

export function visibleTags(tags: string[]) {
  return tags.filter((tag) => !isReservedPropertyTag(tag));
}

export function readNoteProperties(tags: string[]): NoteProperties {
  const result: NoteProperties = {
    kind: "note",
    status: null,
    priority: null,
    due: null,
    remindAt: null,
    recurrence: null,
    completedAt: null,
    snooze: null,
    skippedOccurrences: [],
    movedOccurrences: [],
    snoozeHistory: [],
    reservedTags: [],
  };

  for (const tag of tags) {
    const parsed = parsePropertyTag(tag);
    if (!parsed) continue;

    result.reservedTags.push(tag);

    switch (parsed.key) {
      case "type":
        // Resolved after the loop so legacy mixed `type/*` tags use the
        // registry's precedence instead of whichever tag happens to be last.
        break;
      case "status":
        if (hasOwn(TASK_STATUSES, parsed.value)) {
          result.status = parsed.value as TaskStatus;
        }
        break;
      case "priority":
        if (hasOwn(PRIORITIES, parsed.value)) {
          result.priority = parsed.value as Priority;
        }
        break;
      case "due": {
        const value = normalizeTemporalValue(parsed.value);
        if (value) {
          result.due = { value, allDay: !value.includes("T") };
        }
        break;
      }
      case "remind": {
        const value = normalizeTemporalValue(parsed.value);
        if (value) result.remindAt = value;
        break;
      }
      case "recur": {
        const value = normalizeRecurrence(parsed.value);
        if (value) result.recurrence = value;
        break;
      }
      case "completed": {
        const value = normalizeTemporalValue(parsed.value);
        if (value) result.completedAt = value;
        break;
      }
      case "snooze":
        if (hasOwn(SNOOZE_DURATIONS, parsed.value)) {
          result.snooze = parsed.value as SnoozeDuration;
        }
        break;
      case "skip": {
        for (const code of parsed.value.split(",")) {
          const occurrence = decodeOccurrence(code);
          if (occurrence) result.skippedOccurrences.push(occurrence);
        }
        break;
      }
      case "move": {
        for (const pair of parsed.value.split(",")) {
          const [fromCode, toCode] = pair.split(":");
          const from = decodeOccurrence(fromCode ?? "");
          const to = decodeOccurrence(toCode ?? "");
          if (from && to) result.movedOccurrences.push({ from, to });
        }
        break;
      }
      case "snoozed": {
        for (const entry of parsed.value.split(",")) {
          const separator = entry.indexOf("@");
          const duration = entry.slice(0, separator);
          const at = decodeOccurrence(entry.slice(separator + 1));
          if (separator > 0 && at && hasOwn(SNOOZE_DURATIONS, duration)) {
            result.snoozeHistory.push({
              duration: duration as SnoozeDuration,
              at,
            });
          }
        }
        break;
      }
    }
  }

  result.kind = resolveNoteKind(tags);
  return result;
}

export function isNoteKind(tags: string[], kind: NoteKind) {
  return resolveNoteKind(tags) === kind;
}

export function isTaskNote(tags: string[]) {
  return isNoteKind(tags, "task");
}

export function isReminderNote(tags: string[]) {
  return isNoteKind(tags, "reminder");
}

/**
 * A task is complete when it has an explicit completion timestamp or its
 * status is done. Canceled tasks are not treated as completed.
 */
export function isCompletedTask(properties: NoteProperties) {
  return properties.completedAt !== null || properties.status === "done";
}

/** Kind-neutral alias used by reminder forms and badges. */
export function isCompletedNote(properties: NoteProperties) {
  return isCompletedTask(properties);
}

/** Whether the note carries an explicit completion marker. */
export function hasCompletionMarker(properties: NoteProperties) {
  return properties.kind === "task"
    ? isCompletedTask(properties)
    : properties.completedAt !== null;
}

/** The UI completion flag, including the last-completed timestamp. */
export function isNoteComplete(properties: NoteProperties) {
  return hasCompletionMarker(properties);
}

/**
 * Scheduling treats a recurring note as finished only when no future
 * occurrence remains. Completion history stays on the note, but the next
 * occurrence should still notify and appear in the agenda.
 */
export function isScheduleComplete(properties: NoteProperties, now = new Date()) {
  if (!hasCompletionMarker(properties)) return false;
  if (!properties.recurrence) return true;

  const next = effectiveRemindAt(properties) ?? properties.remindAt;
  return next ? isTemporalBefore(next, now) : true;
}

function propertyTag(key: PropertyKey, value: string | null) {
  if (value === null || !value) return null;
  const tag = `${key}/${value}`;
  return tag.length <= MAX_TAG_LENGTH ? tag : null;
}

function dueTag(due: DueProperty | string | null | undefined) {
  if (!due) return null;
  const value = typeof due === "string" ? due : due.value;
  return propertyTag("due", normalizeTemporalValue(value));
}

/** Packs short values into as few reserved tags as the tag length allows. */
function chunkTagValues(key: PropertyKey, values: string[]) {
  const chunks: string[] = [];
  let current: string[] = [];

  for (const value of values) {
    if (propertyTag(key, value) === null) continue;
    const candidate = [...current, value].join(",");
    if (current.length > 0 && propertyTag(key, candidate) === null) {
      chunks.push(current.join(","));
      current = [value];
    } else {
      current.push(value);
    }
  }
  if (current.length > 0) chunks.push(current.join(","));

  return chunks.map((chunk) => propertyTag(key, chunk)).filter(Boolean) as string[];
}

function skipTags(values: string[]) {
  return chunkTagValues(
    "skip",
    values
      .slice(-MAX_RECURRENCE_EXCEPTIONS)
      .map(encodeOccurrence)
      .filter((code): code is string => Boolean(code)),
  );
}

function moveTags(entries: MovedOccurrence[]) {
  return chunkTagValues(
    "move",
    entries
      .slice(-MAX_RECURRENCE_EXCEPTIONS)
      .map((entry) => {
        const from = encodeOccurrence(entry.from);
        const to = encodeOccurrence(entry.to);
        return from && to ? `${from}:${to}` : null;
      })
      .filter((value): value is string => Boolean(value)),
  );
}

function snoozeLogTags(entries: SnoozeLog[]) {
  return chunkTagValues(
    "snoozed",
    entries
      .slice(-MAX_SNOOZE_HISTORY)
      .map((entry) => {
        const code = encodeOccurrence(entry.at);
        return code ? `${entry.duration}@${code}` : null;
      })
      .filter((value): value is string => Boolean(value)),
  );
}

/**
 * Rewrites only the reserved namespaces present in `patch`; ordinary tags and
 * reserved tags from untouched namespaces are preserved.
 */
export function writePropertyTags(tags: string[], patch: NotePropertyPatch) {
  const removedKeys = new Set<PropertyKey>();
  const additions: string[] = [];

  function replace(key: PropertyKey, ...nextTags: (string | null | undefined)[]) {
    removedKeys.add(key);
    additions.push(...nextTags.filter((tag): tag is string => Boolean(tag)));
  }

  if ("kind" in patch) {
    replace("type", propertyTag("type", patch.kind ?? null));
  }
  if ("status" in patch) {
    replace("status", propertyTag("status", patch.status ?? null));
  }
  if ("priority" in patch) {
    replace("priority", propertyTag("priority", patch.priority ?? null));
  }
  if ("due" in patch) {
    replace("due", dueTag(patch.due));
  }
  if ("remindAt" in patch) {
    replace("remind", propertyTag("remind", normalizeTemporalValue(patch.remindAt ?? "")));
  }
  if ("recurrence" in patch) {
    replace("recur", propertyTag("recur", normalizeRecurrence(patch.recurrence ?? "")));
  }
  if ("completedAt" in patch) {
    replace(
      "completed",
      propertyTag("completed", normalizeTemporalValue(patch.completedAt ?? "")),
    );
  }
  if ("snooze" in patch) {
    replace("snooze", propertyTag("snooze", patch.snooze ?? null));
  }
  if ("skipOccurrences" in patch) {
    replace("skip", ...skipTags(patch.skipOccurrences ?? []));
  }
  if ("moveOccurrences" in patch) {
    replace("move", ...moveTags(patch.moveOccurrences ?? []));
  }
  if ("snoozeLog" in patch) {
    replace("snoozed", ...snoozeLogTags(patch.snoozeLog ?? []));
  }

  const seen = new Set<string>();
  const result: string[] = [];
  const ordinaryTagLimit = Math.max(0, MAX_TAGS_PER_NOTE - additions.length);

  for (const tag of tags) {
    if (tag.length > MAX_TAG_LENGTH) continue;

    const parsed = parsePropertyTag(tag);
    if (parsed && removedKeys.has(parsed.key)) continue;

    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length === ordinaryTagLimit) break;
  }

  for (const tag of additions) {
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length === MAX_TAGS_PER_NOTE) break;
  }

  return result;
}

/**
 * Kind-aware wrapper around `writePropertyTags`. It drops patch fields that
 * the target kind does not own and can optionally strip disallowed legacy
 * reserved tags when the user explicitly changes a note's kind.
 */
export function writeKindPropertyTags(
  tags: string[],
  patch: NotePropertyPatch,
  kind: NoteKind = patch.kind ?? readNoteProperties(tags).kind,
  options: { stripDisallowed?: boolean } = {},
) {
  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[kind]);
  const scoped: NotePropertyPatch = {};

  if ("kind" in patch) scoped.kind = patch.kind;
  if ("status" in patch && allowed.has("status")) scoped.status = patch.status;
  if ("priority" in patch && allowed.has("priority")) {
    scoped.priority = patch.priority;
  }
  if ("due" in patch && allowed.has("due")) scoped.due = patch.due;
  if ("remindAt" in patch && allowed.has("remind")) {
    scoped.remindAt = patch.remindAt;
  }
  if ("recurrence" in patch && allowed.has("recur")) {
    scoped.recurrence = patch.recurrence;
  }
  if ("completedAt" in patch && allowed.has("completed")) {
    scoped.completedAt = patch.completedAt;
  }
  if ("snooze" in patch && allowed.has("snooze")) scoped.snooze = patch.snooze;
  if ("skipOccurrences" in patch && allowed.has("skip")) {
    scoped.skipOccurrences = patch.skipOccurrences;
  }
  if ("moveOccurrences" in patch && allowed.has("move")) {
    scoped.moveOccurrences = patch.moveOccurrences;
  }
  if ("snoozeLog" in patch && allowed.has("snoozed")) {
    scoped.snoozeLog = patch.snoozeLog;
  }

  const next = writePropertyTags(tags, scoped);
  const changedKind = "kind" in patch && patch.kind !== resolveNoteKind(tags);
  if (!options.stripDisallowed && !changedKind) return next;

  return next.filter((tag) => {
    const parsed = parsePropertyTag(tag);
    return !parsed || allowed.has(parsed.key);
  });
}

export function propertyTagsFromProperties(properties: NoteProperties) {
  return writeKindPropertyTags(
    [],
    {
      kind: properties.kind,
      status: properties.status,
      priority: properties.priority,
      due: properties.due,
      remindAt: properties.remindAt,
      recurrence: properties.recurrence,
      completedAt: properties.completedAt,
      snooze: properties.snooze,
      skipOccurrences: properties.skippedOccurrences,
      moveOccurrences: properties.movedOccurrences,
      snoozeLog: properties.snoozeHistory,
    },
    properties.kind,
    { stripDisallowed: true },
  );
}

export function localDateString(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Produces the `YYYY-MM-DDTHH:mm` shape used by reserved temporal tags. */
export function localDateTimeValue(value = new Date()) {
  const hours = String(value.getHours()).padStart(2, "0");
  const minutes = String(value.getMinutes()).padStart(2, "0");
  return `${localDateString(value)}T${hours}:${minutes}`;
}

export function formatTemporalLabel(value: string | null) {
  if (!value) return "";
  const normalized = normalizeTemporalValue(value);
  return normalized ? normalized.replace("T", " · ") : "";
}

export function formatDueLabel(due: DueProperty | null) {
  return due ? formatTemporalLabel(due.value) : "";
}

export function recurrenceLabel(value: Recurrence) {
  const fixed = FIXED_RECURRENCES.find((item) => item === value);
  if (fixed) {
    return {
      daily: "Daily",
      weekly: "Weekly",
      monthly: "Monthly",
      yearly: "Yearly",
    }[fixed];
  }

  const days = Number.parseInt(value, 10);
  return `Every ${days} day${days === 1 ? "" : "s"}`;
}

export function snoozeLabel(value: SnoozeDuration) {
  return {
    "5m": "5 minutes",
    "15m": "15 minutes",
    "30m": "30 minutes",
    "1h": "1 hour",
    "3h": "3 hours",
    "1d": "1 day",
    "1w": "1 week",
  }[value];
}

/**
 * Compact, human-readable metadata for list rows and command hints. Each note
 * kind only summarizes the properties it owns, so legacy mixed tags never
 * surface task or reminder UI on a plain note.
 */
export function notePropertySummary(tags: string[]) {
  const properties = readNoteProperties(tags);
  if (properties.kind === "note") return "";

  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[properties.kind]);
  const parts: string[] = [NOTE_KIND_LABELS[properties.kind]];

  if (allowed.has("completed") && isNoteComplete(properties)) {
    parts.push(properties.kind === "reminder" ? "Done" : "Completed");
  } else if (allowed.has("status") && properties.status) {
    parts.push(TASK_STATUS_LABELS[properties.status]);
  }
  if (allowed.has("priority") && properties.priority) {
    parts.push(`${PRIORITY_LABELS[properties.priority]} priority`);
  }
  if (allowed.has("due") && properties.due) {
    parts.push(`Due ${formatDueLabel(properties.due)}`);
  }
  if (allowed.has("remind") && properties.remindAt) {
    const value =
      properties.kind === "reminder"
        ? (effectiveRemindAt(properties) ?? properties.remindAt)
        : properties.remindAt;
    parts.push(
      properties.kind === "reminder"
        ? formatTemporalLabel(value)
        : `Reminder ${formatTemporalLabel(value)}`,
    );
  }
  if (allowed.has("recur") && properties.recurrence) {
    parts.push(`Repeats ${recurrenceLabel(properties.recurrence)}`);
  }
  if (allowed.has("snooze") && properties.snooze) {
    parts.push(`Snoozed ${snoozeLabel(properties.snooze)}`);
  }

  return parts.join(" · ");
}

/** Backwards-compatible name used by task surfaces from Phase B. */
export function taskPropertySummary(tags: string[]) {
  return notePropertySummary(tags);
}

function dueDateValue(due: DueProperty) {
  const value = normalizeTemporalValue(due.value);
  if (!value) return null;

  if (due.allDay || !value.includes("T")) {
    return { day: value.slice(0, 10), time: null as Date | null };
  }

  const [day, time] = value.split("T");
  const [hours, minutes] = time.split(":").map(Number);
  const [year, month, date] = day.split("-").map(Number);
  return {
    day,
    time: new Date(year, month - 1, date, hours, minutes, 0, 0),
  };
}

export function isDueOverdue(due: DueProperty | null, now = new Date()) {
  if (!due) return false;
  const parsed = dueDateValue(due);
  if (!parsed) return false;

  if (!parsed.time) return parsed.day < localDateString(now);
  return parsed.time.getTime() < now.getTime();
}

export function isDueToday(due: DueProperty | null, now = new Date()) {
  if (!due) return false;
  const parsed = dueDateValue(due);
  if (!parsed) return false;
  return parsed.day === localDateString(now);
}

const SNOOZE_MINUTES: Record<SnoozeDuration, number> = {
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "3h": 180,
  "1d": 24 * 60,
  "1w": 7 * 24 * 60,
};

const REMINDER_SOON_WINDOW_MS = 60 * 60 * 1000;

export type ReminderUrgency =
  | "completed"
  | "unscheduled"
  | "overdue"
  | "soon"
  | "later";

function temporalValueParts(value: string | null | undefined) {
  const normalized = value ? normalizeTemporalValue(value) : null;
  if (!normalized) return null;

  const [day, time] = normalized.split("T");
  if (!time) return { day, time: null as Date | null };

  const [hours, minutes] = time.split(":").map(Number);
  const [year, month, date] = day.split("-").map(Number);
  return {
    day,
    time: new Date(year, month - 1, date, hours, minutes, 0, 0),
  };
}

function isTemporalBefore(value: string, now: Date) {
  const parsed = temporalValueParts(value);
  if (!parsed) return false;
  if (!parsed.time) return parsed.day < localDateString(now);
  return parsed.time.getTime() < now.getTime();
}

/**
 * Applies a snooze duration to the stored reminder time. All-day reminders
 * only shift for whole-day snoozes, so a 15-minute snooze never turns a date
 * into an odd early-morning timestamp.
 */
export function effectiveRemindAt(properties: NoteProperties) {
  const base = properties.remindAt;
  if (!base) return null;
  const parsed = temporalValueParts(base);
  if (!parsed) return null;
  if (!properties.snooze) return base;

  const minutes = SNOOZE_MINUTES[properties.snooze];
  if (!parsed.time) {
    const wholeDays = Math.floor(minutes / (24 * 60));
    if (wholeDays === 0) return base;
    const [year, month, day] = parsed.day.split("-").map(Number);
    return localDateString(new Date(year, month - 1, day + wholeDays));
  }

  return localDateTimeValue(
    new Date(parsed.time.getTime() + minutes * 60 * 1000),
  );
}

export function isReminderOverdue(properties: NoteProperties, now = new Date()) {
  if (isScheduleComplete(properties, now)) return false;
  const effective = effectiveRemindAt(properties);
  return Boolean(effective && isTemporalBefore(effective, now));
}

export function isReminderDueSoon(
  properties: NoteProperties,
  now = new Date(),
) {
  if (isScheduleComplete(properties, now) || isReminderOverdue(properties, now)) {
    return false;
  }
  const effective = effectiveRemindAt(properties);
  const parsed = temporalValueParts(effective);
  if (!parsed) return false;
  if (!parsed.time) return parsed.day === localDateString(now);
  return parsed.time.getTime() <= now.getTime() + REMINDER_SOON_WINDOW_MS;
}

export function reminderUrgency(
  properties: NoteProperties,
  now = new Date(),
): ReminderUrgency {
  if (isScheduleComplete(properties, now)) return "completed";
  if (!properties.remindAt) return "unscheduled";
  if (isReminderOverdue(properties, now)) return "overdue";
  if (isReminderDueSoon(properties, now)) return "soon";
  return "later";
}

export function addRecurrenceInterval(value: string, recurrence: Recurrence) {
  const parsed = temporalValueParts(value);
  if (!parsed) return null;

  const [year, month, day] = parsed.day.split("-").map(Number);
  const date = parsed.time ?? new Date(year, month - 1, day, 12);
  const originalDay = day;
  const daysInMonth = () =>
    new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const addDays = (days: number) => date.setDate(date.getDate() + days);

  switch (recurrence) {
    case "daily":
      addDays(1);
      break;
    case "weekly":
      addDays(7);
      break;
    case "monthly":
      date.setDate(1);
      date.setMonth(date.getMonth() + 1);
      date.setDate(Math.min(originalDay, daysInMonth()));
      break;
    case "yearly":
      date.setDate(1);
      date.setFullYear(date.getFullYear() + 1);
      date.setDate(Math.min(originalDay, daysInMonth()));
      break;
    default: {
      const days = Number.parseInt(recurrence, 10);
      if (!Number.isFinite(days) || days < 1) return null;
      addDays(days);
    }
  }

  return parsed.time ? localDateTimeValue(date) : localDateString(date);
}

/** Moves a repeating reminder to its next occurrence after `now`. */
export function advanceRecurrence(properties: NoteProperties, now = new Date()) {
  if (!properties.recurrence) return null;

  const base = effectiveRemindAt(properties) ?? properties.remindAt;
  if (!base) return null;

  const skipped = new Set(properties.skippedOccurrences);
  let candidate = addRecurrenceInterval(base, properties.recurrence);

  for (let attempts = 0; candidate && attempts < 10_000; attempts += 1) {
    if (skipped.has(candidate)) {
      candidate = addRecurrenceInterval(candidate, properties.recurrence);
      continue;
    }

    const moved = properties.movedOccurrences.find(
      (entry) => entry.from === candidate,
    );
    if (moved) {
      if (isTemporalBefore(moved.to, now)) {
        candidate = addRecurrenceInterval(moved.to, properties.recurrence);
        continue;
      }
      return moved.to;
    }

    if (!isTemporalBefore(candidate, now)) return candidate;
    candidate = addRecurrenceInterval(candidate, properties.recurrence);
  }

  return null;
}
