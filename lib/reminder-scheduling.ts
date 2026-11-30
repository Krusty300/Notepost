/** Occurrence-aware helpers shared by reminder UI, notifications, and cron. */

import { encodeOccurrence } from "@/lib/occurrence-codes";
import {
  addRecurrenceInterval,
  effectiveRemindAt,
  isScheduleComplete,
  localDateTimeValue,
  readNoteProperties,
  writeKindPropertyTags,
  type NoteProperties,
  type NotePropertyPatch,
  type SnoozeDuration,
} from "@/lib/note-properties";

const MAX_OCCURRENCE_SEARCH = 10_000;

export type ReminderOccurrence = {
  value: string;
  at: Date;
};

function temporalToDate(value: string) {
  const [day, time] = value.split("T");
  const [year, month, date] = day.split("-").map(Number);
  if (!day || !Number.isFinite(year)) return null;

  if (!time) return new Date(year, month - 1, date, 12, 0, 0, 0);

  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return new Date(year, month - 1, date, hours, minutes, 0, 0);
}

function resolveOccurrence(
  properties: NoteProperties,
  candidate: string,
): string | null {
  if (properties.skippedOccurrences.includes(candidate)) return null;
  const moved = properties.movedOccurrences.find(
    (entry) => entry.from === candidate,
  );
  return moved?.to ?? candidate;
}

function buildOccurrence(value: string): ReminderOccurrence | null {
  const at = temporalToDate(value);
  return at ? { value, at } : null;
}

/** Stable key used for notification and delivery de-duplication. */
export function occurrenceKey(value: string) {
  return encodeOccurrence(value) ?? value;
}

/** The current or most recent occurrence, honoring snooze and one-off exceptions. */
export function currentOccurrence(
  properties: NoteProperties,
  now = new Date(),
  lookbackMinutes = 30,
): ReminderOccurrence | null {
  if (isScheduleComplete(properties, now)) return null;
  const base = effectiveRemindAt(properties);
  if (!base) return null;

  let candidate: string | null = base;
  let latest: ReminderOccurrence | null = null;

  for (let attempts = 0; candidate && attempts < MAX_OCCURRENCE_SEARCH; attempts += 1) {
    const at = temporalToDate(candidate);
    if (!at) break;
    if (at.getTime() > now.getTime()) break;
    const resolved = resolveOccurrence(properties, candidate);
    const resolvedAt = resolved ? temporalToDate(resolved) : null;
    if (
      resolved &&
      resolvedAt &&
      resolvedAt.getTime() <= now.getTime() &&
      resolvedAt.getTime() >= now.getTime() - lookbackMinutes * 60_000
    ) {
      latest = buildOccurrence(resolved);
    }

    if (!properties.recurrence) break;
    candidate = addRecurrenceInterval(candidate, properties.recurrence);
  }

  return latest;
}

/** The next future occurrence, used by skip/move actions and completion. */
export function nextOccurrence(
  properties: NoteProperties,
  now = new Date(),
): ReminderOccurrence | null {
  if (isScheduleComplete(properties, now)) return null;
  const base = effectiveRemindAt(properties);
  if (!base) return null;

  let candidate: string | null = base;
  for (
    let attempts = 0;
    candidate && attempts < MAX_OCCURRENCE_SEARCH;
    attempts += 1
  ) {
    if (!temporalToDate(candidate)) break;
    const resolved = resolveOccurrence(properties, candidate);
    const resolvedAt = resolved ? temporalToDate(resolved) : null;
    if (resolved && resolvedAt && resolvedAt.getTime() > now.getTime()) {
      return buildOccurrence(resolved);
    }
    if (!properties.recurrence) break;
    candidate = addRecurrenceInterval(candidate, properties.recurrence);
  }

  return null;
}

function patchReminderTags(tags: string[], patch: NotePropertyPatch) {
  return writeKindPropertyTags(tags, patch);
}

/** Property patch that adds a snooze and records it in the audit trail. */
export function snoozePropertyPatch(
  tags: string[],
  duration: SnoozeDuration,
  now = new Date(),
): NotePropertyPatch {
  const properties = readNoteProperties(tags);
  return {
    snooze: duration,
    snoozeLog: [
      ...properties.snoozeHistory,
      { duration, at: localDateTimeValue(now) },
    ],
  };
}

/** Adds a snooze and records it in the note's audit trail. */
export function snoozeWithHistory(
  tags: string[],
  duration: SnoozeDuration,
  now = new Date(),
) {
  return patchReminderTags(tags, snoozePropertyPatch(tags, duration, now));
}

/** Skips one occurrence without changing the repeating series. */
export function skipOccurrence(tags: string[], occurrence: string) {
  const properties = readNoteProperties(tags);
  if (properties.skippedOccurrences.includes(occurrence)) return tags;
  return patchReminderTags(tags, {
    skipOccurrences: [...properties.skippedOccurrences, occurrence],
  });
}

/** Moves one occurrence without changing the repeating series. */
export function moveOccurrence(
  tags: string[],
  from: string,
  to: string,
) {
  const properties = readNoteProperties(tags);
  return patchReminderTags(tags, {
    moveOccurrences: [...properties.movedOccurrences, { from, to }],
  });
}
