/**
 * First-class note kinds.
 *
 * Kinds are stored as reserved `type/*` tags so existing notes, API payloads,
 * imports, and markdown exports keep working without a schema migration. New
 * kinds should be added here first; UI and domain code read the registry
 * instead of hardcoding task-only behavior.
 */

export const NOTE_PROPERTY_KEYS = [
  "type",
  "status",
  "priority",
  "due",
  "remind",
  "recur",
  "completed",
  "snooze",
  "skip",
  "move",
  "snoozed",
] as const;

export type NotePropertyKey = (typeof NOTE_PROPERTY_KEYS)[number];

export const NOTE_KINDS = ["note", "task", "reminder"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
export type EditableNoteKind = Exclude<NoteKind, "note">;

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  note: "Note",
  task: "Task",
  reminder: "Reminder",
};

export const NOTE_KIND_DESCRIPTIONS: Record<NoteKind, string> = {
  note: "A standalone note with no task or reminder controls.",
  task: "Track status, priority, due date, and completion.",
  reminder: "Track when to be reminded, repeating, and snoozing.",
};

/** Reserved namespace values written by the kind picker. */
export const NOTE_KIND_TYPE_VALUES: Record<NoteKind, string> = {
  note: "note",
  task: "task",
  reminder: "reminder",
};

/**
 * Properties each kind owns. A plain note owns only its kind tag; task and
 * reminder properties never leak into the other kind's form or badges.
 */
export const NOTE_KIND_PROPERTY_KEYS: Record<
  NoteKind,
  readonly NotePropertyKey[]
> = {
  note: ["type"],
  task: [
    "type",
    "status",
    "priority",
    "due",
    "remind",
    "recur",
    "completed",
    "snooze",
    "skip",
    "move",
    "snoozed",
  ],
  reminder: [
    "type",
    "remind",
    "recur",
    "completed",
    "snooze",
    "skip",
    "move",
    "snoozed",
  ],
};

/** Later entries win when legacy notes carry more than one `type/*` tag. */
const NOTE_KIND_PRECEDENCE: readonly NoteKind[] = ["note", "task", "reminder"];

export function isNotePropertyKey(value: string): value is NotePropertyKey {
  return NOTE_PROPERTY_KEYS.some((key) => key === value);
}

export function allowsNoteProperty(kind: NoteKind, key: NotePropertyKey) {
  return NOTE_KIND_PROPERTY_KEYS[kind].includes(key);
}

export function noteKindTag(kind: NoteKind) {
  return `type/${NOTE_KIND_TYPE_VALUES[kind]}`;
}

export function noteKindFromTypeValue(value: string): NoteKind | null {
  const normalized = value.trim().toLocaleLowerCase();
  return (
    NOTE_KINDS.find((kind) => NOTE_KIND_TYPE_VALUES[kind] === normalized) ?? null
  );
}

/** Recognizes only registered `type/*` tags, without depending on the parser. */
export function noteKindFromTag(tag: string): NoteKind | null {
  const normalized = tag.trim().toLocaleLowerCase();
  if (!normalized.startsWith("type/")) return null;
  return noteKindFromTypeValue(normalized.slice("type/".length));
}

export function resolveNoteKind(tags: string[]): NoteKind {
  let resolved: NoteKind = "note";
  let highestRank = 0;

  for (const tag of tags) {
    const kind = noteKindFromTag(tag);
    if (!kind) continue;

    const rank = NOTE_KIND_PRECEDENCE.indexOf(kind) + 1;
    if (rank > highestRank) {
      resolved = kind;
      highestRank = rank;
    }
  }

  return resolved;
}
