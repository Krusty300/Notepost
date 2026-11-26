import { describe, expect, it } from "vitest";

import type { Note } from "@/lib/notes-shared";
import {
  filterViewNotes,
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

  it("hides completed tasks unless they are included", () => {
    const done = makeNote("done", ["type/task", "status/done"]);

    expect(filterViewNotes([done], filters())).toEqual([]);
    expect(
      filterViewNotes([done], { ...filters(), includeCompleted: true }),
    ).toEqual([done]);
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
