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

  it("restores notebook names and assignments from a backup", () => {
    const backup = parseNotesBackup(
      JSON.stringify({
        app: "notes",
        version: 3,
        notebooks: ["Work"],
        notes: [
          {
            title: "Assigned",
            content: "Body",
            tags: [],
            pinned: false,
            notebook: "Work",
          },
        ],
      }),
    );

    expect(backup.notebooks).toEqual(["Work"]);
    expect(backup.notes[0].notebook).toBe("Work");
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

  it("normalizes markdown frontmatter notebook", () => {
    const note = parseMarkdownNote(
      "work-note.md",
      [
        "---",
        'notebook: "  Work  notes "',
        "---",
        "",
        "Body text",
      ].join("\n"),
    );

    expect(note.notebook).toBe("Work notes");
    expect(noteToMarkdown(note)).toContain('notebook: "Work notes"');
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
