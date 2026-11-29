import { describe, expect, it } from "vitest";

import { diffNoteLines, summarizeNoteChanges } from "@/lib/note-diff";

describe("diffNoteLines", () => {
  it("reports added and removed lines", () => {
    const rows = diffNoteLines("alpha\nbeta\ngamma", "alpha\nBETA\ngamma");

    expect(rows).toEqual([
      { type: "context", text: "alpha" },
      { type: "removed", text: "beta" },
      { type: "added", text: "BETA" },
      { type: "context", text: "gamma" },
    ]);
  });

  it("marks appended lines as additions", () => {
    const rows = diffNoteLines("one", "one\ntwo");

    expect(rows.filter((row) => row.type === "added")).toEqual([
      { type: "added", text: "two" },
    ]);
  });
});

describe("summarizeNoteChanges", () => {
  it("names title, tags, and content changes", () => {
    expect(
      summarizeNoteChanges(
        { title: "Before", content: "old", tags: ["a"] },
        { title: "After", content: "new", tags: ["b"] },
      ),
    ).toEqual(["Title changed", "Tags changed", "Content changed"]);
  });

  it("ignores tag order", () => {
    expect(
      summarizeNoteChanges(
        { title: "Same", content: "same", tags: ["a", "b"] },
        { title: "Same", content: "same", tags: ["b", "a"] },
      ),
    ).toEqual([]);
  });
});
