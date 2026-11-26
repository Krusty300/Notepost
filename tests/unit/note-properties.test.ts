import { describe, expect, it } from "vitest";

import {
  formatDueLabel,
  isCompletedTask,
  isDueOverdue,
  isDueToday,
  isReservedPropertyTag,
  isTaskNote,
  localDateTimeValue,
  readNoteProperties,
  visibleTags,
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
      "snooze/5m",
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

  it("formats local timestamps and due labels for the editor", () => {
    expect(localDateTimeValue(new Date(2026, 10, 26, 9, 5))).toBe(
      "2026-11-26T09:05",
    );
    expect(formatDueLabel({ value: "2026-11-30T09:00", allDay: false })).toBe(
      "2026-11-30 · 09:00",
    );
    expect(formatDueLabel(null)).toBe("");
  });
});
