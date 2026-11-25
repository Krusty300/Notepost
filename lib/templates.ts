import { parseTagInput } from "@/lib/tag-manager";

export type NoteTemplate = {
  id: string;
  label: string;
  description: string;
  title: string;
  content: string;
  tags: string[];
};

export type SlashCommand = {
  id: string;
  label: string;
  description: string;
  snippet: string;
};

export type SlashQuery = {
  start: number;
  end: number;
  query: string;
};

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "meeting",
    label: "Meeting notes",
    description: "Attendees, agenda, decisions, and action items",
    title: "Meeting notes",
    tags: ["meeting"],
    content: [
      "## Attendees",
      "",
      "- ",
      "",
      "## Agenda",
      "",
      "- ",
      "",
      "## Decisions",
      "",
      "- ",
      "",
      "## Action items",
      "",
      "- [ ] ",
    ].join("\n"),
  },
  {
    id: "project",
    label: "Project brief",
    description: "Goal, scope, milestones, and open questions",
    title: "Project brief",
    tags: ["project", "planning"],
    content: [
      "## Goal",
      "",
      "",
      "## Scope",
      "",
      "- ",
      "",
      "## Milestones",
      "",
      "- [ ] ",
      "",
      "## Open questions",
      "",
      "- ",
    ].join("\n"),
  },
  {
    id: "journal",
    label: "Daily journal",
    description: "Gratitude, highlights, and tomorrow's focus",
    title: "Daily journal",
    tags: ["journal"],
    content: [
      "## Gratitude",
      "",
      "- ",
      "",
      "## Highlights",
      "",
      "- ",
      "",
      "## Tomorrow",
      "",
      "- [ ] ",
    ].join("\n"),
  },
  {
    id: "bug",
    label: "Bug report",
    description: "Steps to reproduce, expected vs actual, and notes",
    title: "Bug report",
    tags: ["bug"],
    content: [
      "## Summary",
      "",
      "",
      "## Steps to reproduce",
      "",
      "1. ",
      "2. ",
      "",
      "## Expected",
      "",
      "",
      "## Actual",
      "",
      "",
      "## Notes",
      "",
      "",
    ].join("\n"),
  },
  {
    id: "checklist",
    label: "Checklist",
    description: "A simple task list with sections",
    title: "Checklist",
    tags: ["tasks"],
    content: ["## To do", "", "- [ ] ", "", "## Done", "", "- [x] "].join(
      "\n",
    ),
  },
];

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    id: "todo",
    label: "Task",
    description: "Insert an unchecked task",
    snippet: "- [ ] ",
  },
  {
    id: "done",
    label: "Completed task",
    description: "Insert a checked task",
    snippet: "- [x] ",
  },
  {
    id: "bullet",
    label: "Bulleted list",
    description: "Insert a bullet item",
    snippet: "- ",
  },
  {
    id: "numbered",
    label: "Numbered list",
    description: "Insert a numbered item",
    snippet: "1. ",
  },
  {
    id: "heading",
    label: "Heading",
    description: "Insert a level-two heading",
    snippet: "## Heading",
  },
  {
    id: "quote",
    label: "Quote",
    description: "Insert a blockquote",
    snippet: "> Quote",
  },
  {
    id: "code",
    label: "Code block",
    description: "Insert a fenced code block",
    snippet: "```ts\n\n```",
  },
  {
    id: "link",
    label: "Link",
    description: "Insert a Markdown link",
    snippet: "[label](https://)",
  },
  {
    id: "divider",
    label: "Divider",
    description: "Insert a horizontal rule",
    snippet: "---",
  },
  {
    id: "table",
    label: "Table",
    description: "Insert a two-column table",
    snippet: "| Column | Column |\n| --- | --- |\n|  |  |",
  },
];

export function getTemplate(id: string) {
  return NOTE_TEMPLATES.find((template) => template.id === id) ?? null;
}

/** Find a `/command` token immediately before the caret. */
export function findSlashQuery(value: string, caret: number): SlashQuery | null {
  const upto = value.slice(0, Math.max(0, Math.min(caret, value.length)));
  const start = upto.lastIndexOf("/");

  if (start < 0) return null;

  const preceding = start === 0 ? "" : upto[start - 1];
  if (preceding && !/\s/.test(preceding)) return null;

  const query = upto.slice(start + 1);
  if (query.length > 24 || /\s/.test(query)) return null;

  return { start, end: upto.length, query };
}

export function filterSlashCommands(query: string) {
  const normalized = query.trim().toLocaleLowerCase();

  if (!normalized) return SLASH_COMMANDS;

  return SLASH_COMMANDS.filter((command) =>
    `${command.id} ${command.label}`.toLocaleLowerCase().includes(normalized),
  );
}

export function replaceSlashToken(
  value: string,
  query: SlashQuery,
  snippet: string,
) {
  const before = value.slice(0, query.start);
  const after = value.slice(query.end);
  const content = `${before}${snippet}${after}`;

  return { content, caret: before.length + snippet.length };
}

type TemplateForm = {
  title: string;
  content: string;
  tags: string;
};

export function applyTemplateToForm(form: TemplateForm, template: NoteTemplate) {
  const title = form.title.trim() ? form.title : template.title;
  const content = form.content.trim()
    ? `${form.content.trimEnd()}\n\n${template.content}`
    : template.content;
  const tags = parseTagInput(`${form.tags}, ${template.tags.join(", ")}`);

  return {
    title: title.slice(0, 200),
    content: content.slice(0, 20_000),
    tags: tags.join(", "),
  };
}

export function formatSelection(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
) {
  const selected = value.slice(start, end) || placeholder;
  const content = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;

  return {
    content,
    selectionStart: start + before.length,
    selectionEnd: start + before.length + selected.length,
  };
}

export function formatLines(
  value: string,
  start: number,
  end: number,
  prefix: string,
) {
  const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const newline = value.indexOf("\n", end);
  const lineEnd = newline === -1 ? value.length : newline;
  const block = value.slice(lineStart, lineEnd);
  const formatted = block
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
  const content = `${value.slice(0, lineStart)}${formatted}${value.slice(lineEnd)}`;

  return {
    content,
    selectionStart: lineStart + prefix.length,
    selectionEnd: lineStart + formatted.length,
  };
}
