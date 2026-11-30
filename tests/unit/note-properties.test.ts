import { describe, expect, it } from "vitest";

import {
  advanceRecurrence,
  effectiveRemindAt,
  formatDueLabel,
  isCompletedTask,
  isDueOverdue,
  isDueToday,
  isNoteKind,
  isScheduleComplete,
  isReminderDueSoon,
  isReminderNote,
  isReminderOverdue,
  isReservedPropertyTag,
  isTaskNote,
  localDateTimeValue,
  noteKindTag,
  notePropertySummary,
  propertyTagsFromProperties,
  readNoteProperties,
  reminderUrgency,
  resolveNoteKind,
  taskPropertySummary,
  visibleTags,
  writeKindPropertyTags,
  writePropertyTags,
} from "@/lib/note-properties";

describe("note property tags", () => {
  it("parses task properties while keeping free-form tags", () => {
    const properties = readNoteProperties([
      "work",
      "type/task",
      "status/doing",
      "priority/high",
      "due/2026-11-30",
      "remind/2026-11-30T09:00",
      "recur/weekly",
      "completed/2026-11-29",
      "snooze/15m",
    ]);

    expect(properties).toMatchObject({
      kind: "task",
      status: "doing",
      priority: "high",
      due: { value: "2026-11-30", allDay: true },
      remindAt: "2026-11-30T09:00",
      recurrence: "weekly",
      completedAt: "2026-11-29",
      snooze: "15m",
    });
    expect(properties.reservedTags).toContain("type/task");
    expect(visibleTags(["work", "type/task"])).toEqual(["work"]);
  });

  it("keeps invalid reserved values as tags without inventing properties", () => {
    const properties = readNoteProperties([
      "status/almost-done",
      "due/2026-02-30",
      "remind/2026-11-30T25:00",
      "recur/900d",
      "snooze/7m",
      "type/event",
    ]);

    expect(properties.kind).toBe("note");
    expect(properties.status).toBeNull();
    expect(properties.due).toBeNull();
    expect(properties.remindAt).toBeNull();
    expect(properties.recurrence).toBeNull();
    expect(properties.snooze).toBeNull();
    expect(properties.reservedTags).toHaveLength(6);
    expect(isReservedPropertyTag("status/almost-done")).toBe(true);
    expect(isReservedPropertyTag("#work")).toBe(false);
  });

  it("distinguishes all-day and timed due dates", () => {
    const allDay = readNoteProperties(["due/2026-11-30"]);
    const timed = readNoteProperties(["due/2026-11-30T17:05"]);

    expect(allDay.due).toEqual({ value: "2026-11-30", allDay: true });
    expect(timed.due).toEqual({ value: "2026-11-30T17:05", allDay: false });
    expect(isTaskNote(["type/task", "status/todo"])).toBe(true);
  });

  it("parses reminders as a first-class kind", () => {
    const properties = readNoteProperties([
      "type/reminder",
      "remind/2026-11-30T09:00",
      "recur/weekly",
      "snooze/1h",
      "status/done",
      "priority/high",
    ]);

    expect(properties.kind).toBe("reminder");
    expect(properties.remindAt).toBe("2026-11-30T09:00");
    expect(isReminderNote(["type/reminder"])).toBe(true);
    expect(isNoteKind(["type/note"], "note")).toBe(true);
    expect(resolveNoteKind(["type/note", "type/task", "type/reminder"])).toBe(
      "reminder",
    );
    // Legacy mixed properties are preserved by the parser but do not change kind.
    expect(properties.status).toBe("done");
    expect(properties.priority).toBe("high");
  });
});

describe("writePropertyTags", () => {
  it("replaces only the namespaces present in the patch", () => {
    expect(
      writePropertyTags(
        ["work", "status/todo", "due/2026-11-30", "priority/low"],
        { status: "done" },
      ),
    ).toEqual(["work", "due/2026-11-30", "priority/low", "status/done"]);
  });

  it("removes a property when its patch value is null", () => {
    expect(
      writePropertyTags(["work", "status/todo"], { status: null }),
    ).toEqual(["work"]);
  });

  it("preserves room for property tags when the tag list is full", () => {
    const tags = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    const result = writePropertyTags(tags, { kind: "task", status: "todo" });

    expect(result).toHaveLength(10);
    expect(result).toContain("type/task");
    expect(result).toContain("status/todo");
  });

  it("round-trips serialized properties through the parser", () => {
    const tags = writePropertyTags(["work"], {
      kind: "task",
      status: "todo",
      priority: "medium",
      due: "2026-12-01T08:30",
      recurrence: "7d",
    });

    expect(readNoteProperties(tags)).toMatchObject({
      kind: "task",
      status: "todo",
      priority: "medium",
      due: { value: "2026-12-01T08:30", allDay: false },
      recurrence: "7d",
    });
  });

  it("writes only properties owned by the target kind", () => {
    const reminderTags = writeKindPropertyTags(
      ["type/task", "status/todo"],
      { kind: "reminder", remindAt: "2026-12-02T08:00" },
      "reminder",
    );
    expect(reminderTags).toContain("type/reminder");
    expect(reminderTags).toContain("remind/2026-12-02T08:00");
    expect(reminderTags).not.toContain("status/todo");

    const stripped = writeKindPropertyTags(
      ["type/task", "status/todo", "priority/high", "work"],
      { kind: "note" },
      "note",
      { stripDisallowed: true },
    );
    expect(stripped).toEqual(["work", "type/note"]);
  });

  it("serializes an explicit note kind and only owned reminder properties", () => {
    expect(propertyTagsFromProperties(readNoteProperties(["work"]))).toContain(
      noteKindTag("note"),
    );
    const reminder = propertyTagsFromProperties(
      readNoteProperties([
        "type/reminder",
        "remind/2026-12-02T08:00",
        "recur/daily",
        "status/done",
        "due/2026-12-01",
      ]),
    );
    expect(reminder).toContain("type/reminder");
    expect(reminder).toContain("remind/2026-12-02T08:00");
    expect(reminder).toContain("recur/daily");
    expect(reminder).not.toContain("status/done");
    expect(reminder).not.toContain("due/2026-12-01");
  });
});

describe("due helpers", () => {
  const now = new Date(2026, 10, 26, 12, 0, 0);

  it("treats an earlier all-day date as overdue", () => {
    expect(
      isDueOverdue({ value: "2026-11-25", allDay: true }, now),
    ).toBe(true);
    expect(isDueOverdue({ value: "2026-11-26", allDay: true }, now)).toBe(false);
    expect(isDueToday({ value: "2026-11-26", allDay: true }, now)).toBe(true);
  });

  it("compares timed due dates against the current time", () => {
    expect(
      isDueOverdue({ value: "2026-11-26T09:00", allDay: false }, now),
    ).toBe(true);
    expect(
      isDueOverdue({ value: "2026-11-26T17:00", allDay: false }, now),
    ).toBe(false);
  });
});

describe("completion helpers", () => {
  it("treats a done status or completion timestamp as complete", () => {
    expect(isCompletedTask(readNoteProperties(["status/done"]))).toBe(true);
    expect(
      isCompletedTask(readNoteProperties(["completed/2026-11-26T12:00"])),
    ).toBe(true);
    expect(isCompletedTask(readNoteProperties(["status/canceled"]))).toBe(false);
  });

  it("reactivates recurring notes once their next occurrence is scheduled", () => {
    const now = new Date(2026, 10, 29, 12, 0, 0);
    const completed = readNoteProperties([
      "type/reminder",
      "remind/2026-11-30T09:00",
      "recur/daily",
      "completed/2026-11-29T12:00",
    ]);

    expect(isCompletedTask(completed)).toBe(true);
    expect(isScheduleComplete(completed, now)).toBe(false);

    const finished = readNoteProperties([
      "type/reminder",
      "remind/2026-11-28T09:00",
      "recur/daily",
      "completed/2026-11-29T12:00",
    ]);
    expect(isScheduleComplete(finished, now)).toBe(true);
  });

  it("formats local timestamps and due labels for the editor", () => {
    expect(localDateTimeValue(new Date(2026, 10, 26, 9, 5))).toBe(
      "2026-11-26T09:05",
    );
    expect(formatDueLabel({ value: "2026-11-30T09:00", allDay: false })).toBe(
      "2026-11-30 · 09:00",
    );
    expect(formatDueLabel(null)).toBe("");
  });

  it("summarizes task properties without leaking reserved tag syntax", () => {
    const summary = taskPropertySummary([
      "work",
      "type/task",
      "status/doing",
      "priority/high",
      "due/2026-12-01T09:00",
      "recur/3d",
      "snooze/15m",
    ]);

    expect(summary).toBe(
      "Task · In progress · High priority · Due 2026-12-01 · 09:00 · Repeats Every 3 days · Snoozed 15 minutes",
    );
    expect(summary).not.toContain("status/doing");
    expect(summary).not.toContain("type/task");
  });

  it("uses Completed for done or timestamped tasks", () => {
    expect(taskPropertySummary(["type/task", "status/done"])).toBe(
      "Task · Completed",
    );
    expect(taskPropertySummary(["type/task", "completed/2026-11-26T12:00"])).toBe(
      "Task · Completed",
    );
    expect(taskPropertySummary(["work"])).toBe("");
  });

  it("hides legacy task properties on standalone notes", () => {
    expect(
      notePropertySummary([
        "type/note",
        "status/doing",
        "priority/high",
        "due/2026-12-01",
        "completed/2026-11-26T12:00",
      ]),
    ).toBe("");
    expect(
      notePropertySummary([
        "work",
        "status/doing",
        "priority/high",
        "due/2026-12-01",
      ]),
    ).toBe("");
  });

  it("summarizes reminder properties without task fields", () => {
    expect(
      notePropertySummary([
        "type/reminder",
        "remind/2026-12-02T08:00",
        "recur/weekly",
        "snooze/1h",
        "status/done",
        "priority/high",
        "due/2026-12-01",
      ]),
    ).toBe(
      "Reminder · 2026-12-02 · 09:00 · Repeats Weekly · Snoozed 1 hour",
    );
  });
});

describe("reminder urgency and recurrence", () => {
  const now = new Date(2026, 10, 26, 12, 0, 0);

  const reminder = (...tags: string[]) =>
    readNoteProperties(["type/reminder", ...tags]);

  it("applies snooze durations to the effective reminder time", () => {
    expect(
      effectiveRemindAt(reminder("remind/2026-11-26T10:00", "snooze/15m")),
    ).toBe("2026-11-26T10:15");
    expect(
      effectiveRemindAt(reminder("remind/2026-11-26", "snooze/1d")),
    ).toBe("2026-11-27");
    expect(
      effectiveRemindAt(reminder("remind/2026-11-26", "snooze/15m")),
    ).toBe("2026-11-26");
  });

  it("detects overdue, due soon, and all-day urgency", () => {
    const overdue = reminder("remind/2026-11-26T11:00");
    const soon = reminder("remind/2026-11-26T12:30");
    const later = reminder("remind/2026-11-27T12:00");
    const today = reminder("remind/2026-11-26");
    const yesterday = reminder("remind/2026-11-25");

    expect(isReminderOverdue(overdue, now)).toBe(true);
    expect(isReminderDueSoon(overdue, now)).toBe(false);
    expect(isReminderOverdue(soon, now)).toBe(false);
    expect(isReminderDueSoon(soon, now)).toBe(true);
    expect(reminderUrgency(later, now)).toBe("later");
    expect(reminderUrgency(today, now)).toBe("soon");
    expect(reminderUrgency(yesterday, now)).toBe("overdue");
    expect(reminderUrgency(reminder("snooze/1h"), now)).toBe("unscheduled");
    expect(
      reminderUrgency(reminder("remind/2026-11-25", "completed/2026-11-26T11:00"), now),
    ).toBe("completed");
  });

  it("advances repeating reminders past the current time", () => {
    expect(
      advanceRecurrence(reminder("remind/2026-11-25T09:00", "recur/daily"), now),
    ).toBe("2026-11-27T09:00");
    expect(
      advanceRecurrence(reminder("remind/2026-11-26T09:00", "recur/weekly"), now),
    ).toBe("2026-12-03T09:00");
    expect(
      advanceRecurrence(reminder("remind/2026-01-31", "recur/monthly"), now),
    ).toBe("2026-11-28");
    expect(
      advanceRecurrence(reminder("remind/2028-02-29", "recur/yearly"), now),
    ).toBe("2029-02-28");
    expect(advanceRecurrence(reminder("remind/2026-11-25T09:00"), now)).toBeNull();
  });
});
