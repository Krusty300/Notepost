import { describe, expect, it } from "vitest";

import {
  markdownFileName,
  noteToMarkdown,
  parseMarkdownNote,
  parseNotesBackup,
} from "@/lib/notes-files";

describe("backup files", () => {
  it("accepts an empty account backup", () => {
    expect(
      parseNotesBackup(
        JSON.stringify({ app: "notes", version: 2, notes: [], images: [] }),
      ).notes,
    ).toEqual([]);
  });

  it("rejects a malformed backup", () => {
    expect(() => parseNotesBackup("{not json")).toThrow();
    expect(() => parseNotesBackup(JSON.stringify({ notes: [{}] }))).toThrow();
  });

  it("normalizes markdown frontmatter tags", () => {
    const note = parseMarkdownNote(
      "my-note.md",
      [
        "---",
        'title: "Tagged note"',
        'tags: ["#work", " ideas "]',
        "pinned: true",
        "---",
        "",
        "Body text",
      ].join("\n"),
    );

    expect(note.title).toBe("Tagged note");
    expect(note.tags).toEqual(["work", "ideas"]);
    expect(note.pinned).toBe(true);
    expect(note.content).toBe("Body text");
  });

  it("round-trips a note through markdown and avoids filename collisions", () => {
    const note = parseMarkdownNote("draft.md", "Some content");
    const markdown = noteToMarkdown(note);
    const parsed = parseMarkdownNote("draft.md", markdown);

    expect(parsed.title).toBe(note.title);
    expect(parsed.content.trimEnd()).toBe("Some content");

    const used = new Set<string>();
    expect(markdownFileName("My Note", used)).toBe("my-note.md");
    expect(markdownFileName("My Note", used)).toBe("my-note-2.md");
  });
});
