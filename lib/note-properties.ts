import { MAX_TAG_LENGTH, MAX_TAGS_PER_NOTE } from "@/lib/tag-manager";

export const TASK_STATUSES = ["todo", "doing", "done", "canceled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const FIXED_RECURRENCES = ["daily", "weekly", "monthly", "yearly"] as const;
export type Recurrence = (typeof FIXED_RECURRENCES)[number] | `${number}d`;

export const SNOOZE_DURATIONS = ["15m", "1h", "1d"] as const;
export type SnoozeDuration = (typeof SNOOZE_DURATIONS)[number];

export const PROPERTY_KEYS = [
  "type",
  "status",
  "priority",
  "due",
  "remind",
  "recur",
  "completed",
  "snooze",
] as const;
export type PropertyKey = (typeof PROPERTY_KEYS)[number];

export type DueProperty = {
  value: string;
  allDay: boolean;
};

export type NoteProperties = {
  kind: "note" | "task";
  status: TaskStatus | null;
  priority: Priority | null;
  due: DueProperty | null;
  remindAt: string | null;
  recurrence: Recurrence | null;
  completedAt: string | null;
  snooze: SnoozeDuration | null;
  /** Every reserved tag, including values the parser did not recognize. */
  reservedTags: string[];
};

export type NotePropertyPatch = {
  kind?: "note" | "task" | null;
  status?: TaskStatus | null;
  priority?: Priority | null;
  due?: DueProperty | string | null;
  remindAt?: string | null;
  recurrence?: Recurrence | null;
  completedAt?: string | null;
  snooze?: SnoozeDuration | null;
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
    reservedTags: [],
  };

  for (const tag of tags) {
    const parsed = parsePropertyTag(tag);
    if (!parsed) continue;

    result.reservedTags.push(tag);

    switch (parsed.key) {
      case "type":
        if (parsed.value === "task") result.kind = "task";
        if (parsed.value === "note") result.kind = "note";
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
    }
  }

  return result;
}

export function isTaskNote(tags: string[]) {
  return readNoteProperties(tags).kind === "task";
}

/**
 * A task is complete when it has an explicit completion timestamp or its
 * status is done. Canceled tasks are not treated as completed.
 */
export function isCompletedTask(properties: NoteProperties) {
  return properties.completedAt !== null || properties.status === "done";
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

/**
 * Rewrites only the reserved namespaces present in `patch`; ordinary tags and
 * reserved tags from untouched namespaces are preserved.
 */
export function writePropertyTags(tags: string[], patch: NotePropertyPatch) {
  const removedKeys = new Set<PropertyKey>();
  const additions: string[] = [];

  function replace(key: PropertyKey, tag: string | null) {
    if (tag === undefined) return;
    removedKeys.add(key);
    if (tag) additions.push(tag);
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

export function propertyTagsFromProperties(properties: NoteProperties) {
  return writePropertyTags([], {
    kind: properties.kind === "task" ? "task" : null,
    status: properties.status,
    priority: properties.priority,
    due: properties.due,
    remindAt: properties.remindAt,
    recurrence: properties.recurrence,
    completedAt: properties.completedAt,
    snooze: properties.snooze,
  });
}

function localDateString(value: Date) {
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

export function formatDueLabel(due: DueProperty | null) {
  if (!due) return "";
  const value = normalizeTemporalValue(due.value);
  if (!value) return "";
  return value.replace("T", " · ");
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
