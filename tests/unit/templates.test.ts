import { describe, expect, it } from "vitest";

import {
  NOTE_TEMPLATES,
  SLASH_COMMANDS,
  applyTemplateToForm,
  filterSlashCommands,
  findSlashQuery,
  formatLines,
  formatSelection,
  getTemplate,
  replaceSlashToken,
} from "@/lib/templates";

describe("note templates", () => {
  it("exposes unique templates with unique ids", () => {
    const ids = NOTE_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getTemplate("meeting")?.label).toBe("Meeting notes");
    expect(getTemplate("missing")).toBeNull();
  });

  it("fills an empty form without truncating template content", () => {
    const template = getTemplate("meeting");
    expect(template).not.toBeNull();

    const result = applyTemplateToForm(
      { title: "", content: "", tags: "" },
      template!,
    );

    expect(result.title).toBe("Meeting notes");
    expect(result.content).toBe(template!.content);
    expect(result.tags).toBe("meeting");
  });

  it("appends to an existing draft and merges tags", () => {
    const result = applyTemplateToForm(
      { title: "Sprint planning", content: "Existing notes", tags: "#work, ideas" },
      getTemplate("project")!,
    );

    expect(result.title).toBe("Sprint planning");
    expect(result.content).toContain("Existing notes");
    expect(result.content).toContain("## Goal");
    expect(result.tags).toBe("work, ideas, project, planning");
  });

  it("respects the content limit", () => {
    const result = applyTemplateToForm(
      { title: "Long", content: "x".repeat(19_990), tags: "" },
      getTemplate("meeting")!,
    );
    expect(result.content).toHaveLength(20_000);
  });
});

describe("slash commands", () => {
  it("finds a slash token at the start of a line or after whitespace", () => {
    expect(findSlashQuery("to", 2)).toBeNull();
    expect(findSlashQuery("/to", 3)).toEqual({ start: 0, end: 3, query: "to" });
    expect(findSlashQuery("Hello /li", 9)).toEqual({
      start: 6,
      end: 9,
      query: "li",
    });
    expect(findSlashQuery("url/to", 6)).toBeNull();
    expect(findSlashQuery("/todo more", 10)).toBeNull();
  });

  it("filters commands by id and label", () => {
    expect(filterSlashCommands("").length).toBe(SLASH_COMMANDS.length);
    expect(filterSlashCommands("todo").map((command) => command.id)).toEqual([
      "todo",
    ]);
    expect(filterSlashCommands("task").map((command) => command.id)).toContain(
      "todo",
    );
  });

  it("replaces the typed token with the snippet", () => {
    const query = findSlashQuery("Write /to", 9)!;
    const result = replaceSlashToken("Write /to", query, "- [ ] ");
    expect(result.content).toBe("Write - [ ] ");
    expect(result.caret).toBe(12);
  });
});

describe("inline formatting", () => {
  it("wraps the selected text", () => {
    const result = formatSelection("hello world", 6, 11, "**", "**", "bold");
    expect(result.content).toBe("hello **world**");
    expect(result.selectionStart).toBe(8);
    expect(result.selectionEnd).toBe(13);
  });

  it("prefixes every line in the selection", () => {
    const result = formatLines("one\ntwo", 0, 7, "- ");
    expect(result.content).toBe("- one\n- two");
    expect(result.selectionStart).toBe(2);
    expect(result.selectionEnd).toBe(11);
  });
});
