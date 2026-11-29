import { describe, expect, it } from "vitest";

import type { Note } from "@/lib/notes-shared";
import {
  filterViewNotes,
  groupReminderAgenda,
  groupViewNotes,
  matchesViewFilters,
  sortViewNotes,
} from "@/lib/view-filters";
import { createDefaultViewState } from "@/lib/view-store";

function makeNote(id: string, tags: string[], overrides: Partial<Note> = {}): Note {
  return {
    id,
    title: `Note ${id}`,
    content: "Body",
    tags,
    pinned: false,
    notebookId: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-20T00:00:00.000Z",
    ...overrides,
  };
}

const filters = () => createDefaultViewState().filters;

describe("view filters", () => {
  it("matches query, status, priority, notebook, tag, and due range filters", () => {
    const note = makeNote(
      "one",
      ["work", "type/task", "status/doing", "priority/high", "due/2026-11-30"],
      { title: "Write spec", notebookId: "notebook-1" },
    );

    expect(
      matchesViewFilters(note, {
        ...filters(),
        query: "spec",
      }),
    ).toBe(true);
    expect(
      matchesViewFilters(note, {
        ...filters(),
        statuses: ["doing"],
        priorities: ["high"],
        notebooks: ["notebook-1"],
        tags: ["work"],
        range: { from: "2026-11-01", to: "2026-11-30" },
      }),
    ).toBe(true);
    expect(
      matchesViewFilters(note, { ...filters(), statuses: ["todo"] }),
    ).toBe(false);
    expect(
      matchesViewFilters(note, {
        ...filters(),
        range: { from: "2026-12-01", to: "2026-12-31" },
      }),
    ).toBe(false);
  });

  it("hides completed tasks only when the completion filter applies", () => {
    const done = makeNote("done", ["type/task", "status/done"]);

    expect(filterViewNotes([done], filters())).toEqual([]);
    expect(filterViewNotes([done], filters(), { hideCompleted: false })).toEqual([
      done,
    ]);
    expect(
      filterViewNotes([done], { ...filters(), includeCompleted: true }),
    ).toEqual([done]);
  });

  it("filters by note kind without changing saved filters", () => {
    const task = makeNote("task", ["type/task", "status/todo"]);
    const reminder = makeNote("reminder", [
      "type/reminder",
      "remind/2026-12-02T08:00",
    ]);
    const plain = makeNote("plain", ["status/doing"]);

    expect(
      filterViewNotes([task, reminder, plain], filters(), {
        kind: "reminder",
        hideCompleted: false,
      }),
    ).toEqual([reminder]);
    expect(
      filterViewNotes([task, reminder, plain], filters(), {
        kind: "task",
        hideCompleted: false,
      }),
    ).toEqual([task]);
    expect(
      matchesViewFilters(
        reminder,
        { ...filters(), range: { from: "2026-12-01", to: "2026-12-31" } },
        { kind: "reminder", hideCompleted: false },
      ),
    ).toBe(true);
    expect(
      matchesViewFilters(reminder, { ...filters(), statuses: ["todo"] }, {
        kind: "reminder",
        hideCompleted: false,
      }),
    ).toBe(false);
  });

  it("sorts by API-compatible and property-based modes", () => {
    const notes = [
      makeNote("late", ["type/task", "priority/low", "due/2026-12-20"], {
        updatedAt: "2026-11-18T00:00:00.000Z",
      }),
      makeNote("soon", ["type/task", "priority/high", "due/2026-11-28"], {
        updatedAt: "2026-11-19T00:00:00.000Z",
      }),
      makeNote("none", [], { updatedAt: "2026-11-21T00:00:00.000Z" }),
    ];

    expect(sortViewNotes(notes, "updated").map((note) => note.id)).toEqual([
      "none",
      "soon",
      "late",
    ]);
    expect(sortViewNotes(notes, "due").map((note) => note.id)).toEqual([
      "soon",
      "late",
      "none",
    ]);
    expect(sortViewNotes(notes, "priority").map((note) => note.id)).toEqual([
      "soon",
      "late",
      "none",
    ]);
  });

  it("sorts table views by notebook and visible tags", () => {
    const notes = [
      makeNote("zebra", ["zebra"], { notebookId: "notebook-b" }),
      makeNote("apple", ["apple"], { notebookId: "notebook-a" }),
      makeNote("unorganized", ["banana"], { notebookId: null }),
    ];

    expect(sortViewNotes(notes, "notebook").map((note) => note.id)).toEqual([
      "unorganized",
      "apple",
      "zebra",
    ]);
    expect(sortViewNotes(notes, "tags").map((note) => note.id)).toEqual([
      "apple",
      "unorganized",
      "zebra",
    ]);
  });

  it("sorts reminders by their reminder time", () => {
    const notes = [
      makeNote("later", ["type/reminder", "remind/2026-12-10T09:00"]),
      makeNote("sooner", ["type/reminder", "remind/2026-12-02T09:00"]),
    ];

    expect(sortViewNotes(notes, "due").map((note) => note.id)).toEqual([
      "sooner",
      "later",
    ]);
  });

  it("groups notes by status, priority, or notebook", () => {
    const notes = [
      makeNote("todo", ["type/task", "status/todo", "priority/high"]),
      makeNote("doing", [
        "type/task",
        "status/doing",
        "priority/medium",
      ], { notebookId: "notebook-1" }),
      makeNote("plain", []),
    ];
    const notebooks = [
      {
        id: "notebook-1",
        name: "Work",
        noteCount: 1,
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-11-01T00:00:00.000Z",
      },
    ];

    expect(
      groupViewNotes(notes, "status", notebooks).map((group) => group.id),
    ).toEqual(["todo", "doing", "no-status"]);
    expect(
      groupViewNotes(notes, "priority", notebooks).map((group) => group.id),
    ).toEqual(["medium", "high", "no-priority"]);
    expect(
      groupViewNotes(notes, "notebook", notebooks).map((group) => group.id),
    ).toEqual(["notebook-1", "unorganized"]);
    expect(groupViewNotes(notes, "none", notebooks)).toHaveLength(1);
  });
});

describe("reminder agenda", () => {
  const now = new Date(2026, 10, 26, 12, 0, 0);

  it("groups reminders by urgency and chronological day", () => {
    const notes = [
      makeNote("overdue", ["type/reminder", "remind/2026-11-25T09:00"]),
      makeNote("today", ["type/reminder", "remind/2026-11-26T15:00"]),
      makeNote("tomorrow", ["type/reminder", "remind/2026-11-27T09:00"]),
      makeNote("future", ["type/reminder", "remind/2026-12-01"]),
      makeNote("undated", ["type/reminder"]),
      makeNote("done", [
        "type/reminder",
        "remind/2026-11-25T09:00",
        "completed/2026-11-26T10:00",
      ]),
    ];

    const groups = groupReminderAgenda(notes, now);
    expect(groups.map((group) => group.label)).toEqual([
      "Overdue",
      "Today",
      "Tomorrow",
      "December 1, 2026",
      "No reminder date",
      "Done",
    ]);
    expect(groups[0]?.notes.map((note) => note.id)).toEqual(["overdue"]);
    expect(groups[5]?.notes.map((note) => note.id)).toEqual(["done"]);
  });

  it("uses the snoozed time for agenda placement and sorting", () => {
    const notes = [
      makeNote("snoozed", [
        "type/reminder",
        "remind/2026-11-26T12:30",
        "snooze/1h",
      ]),
      makeNote("later", ["type/reminder", "remind/2026-11-26T18:00"]),
    ];

    const groups = groupReminderAgenda(notes, now);
    expect(groups.map((group) => group.label)).toEqual(["Today"]);
    expect(groups[0]?.notes.map((note) => note.id)).toEqual([
      "snoozed",
      "later",
    ]);
  });
});
