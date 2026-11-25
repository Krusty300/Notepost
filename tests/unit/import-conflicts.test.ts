import { describe, expect, it } from "vitest";

import {
  createImportResolver,
  normalizeImportTitle,
  outcomeFromResolution,
  resolveImportNotes,
} from "@/lib/import-conflicts";
import type { ImportedNote } from "@/lib/notes-files";

function note(title: string): ImportedNote {
  return { title, content: "Body", tags: [], pinned: false };
}

const existing = [{ id: "existing-1", title: "Meeting notes" }];

describe("import conflict resolution", () => {
  it("normalizes titles case-insensitively", () => {
    expect(normalizeImportTitle("  MEETING NOTES  ")).toBe("meeting notes");
  });

  it("skips notes whose title already exists", () => {
    const result = resolveImportNotes(
      [note("  meeting NOTES "), note("New idea")],
      existing,
      "skip",
    );

    expect(result.create.map((item) => item.title)).toEqual(["New idea"]);
    expect(result.skipped).toBe(1);
    expect(result.conflicts).toEqual([
      { index: 0, title: "  meeting NOTES ", existingId: "existing-1" },
    ]);
  });

  it("updates matching notes without creating duplicates", () => {
    const result = resolveImportNotes(
      [note("meeting notes")],
      existing,
      "update",
    );

    expect(result.update).toHaveLength(1);
    expect(result.update[0]?.id).toBe("existing-1");
    expect(result.create).toHaveLength(0);
  });

  it("renames duplicates in the file and conflicts with existing notes", () => {
    const result = resolveImportNotes(
      [note("Meeting notes"), note("MEETING NOTES"), note("Fresh")],
      existing,
      "rename",
    );

    expect(result.create.map((item) => item.title)).toEqual([
      "Meeting notes (import 2)",
      "MEETING NOTES (import 3)",
      "Fresh",
    ]);
    expect(result.renamed).toBe(2);
    expect(result.skipped).toBe(0);
  });

  it("keeps conflict state across one-at-a-time streaming calls", () => {
    const resolve = createImportResolver(existing, "rename");

    expect(resolve(note("Meeting notes"), 0)).toMatchObject({
      action: "create",
      renamed: true,
    });
    expect(resolve(note("MEETING NOTES"), 1)).toMatchObject({
      action: "create",
      renamed: true,
    });
    expect(resolve(note("Fresh"), 2)).toMatchObject({
      action: "create",
      renamed: false,
    });
  });

  it("summarizes resolution outcomes", () => {
    const result = resolveImportNotes(
      [note("meeting notes"), note("Fresh")],
      existing,
      "skip",
    );

    expect(outcomeFromResolution(result)).toEqual({
      createCount: 1,
      updateCount: 0,
      skippedCount: 1,
      renamedCount: 0,
    });
  });
});
