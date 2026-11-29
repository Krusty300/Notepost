import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildCalendarEvent, noteCalendarEvent } from "@/lib/calendar";
import {
  rehypeChecklistLines,
  toggleMarkdownChecklist,
} from "@/lib/checklists";
import {
  readFocusMode,
  readNoteScroll,
  writeFocusMode,
  writeNoteScroll,
} from "@/lib/note-reading";
import { rehypeFindMatches } from "@/lib/note-find";
import { readNoteProperties } from "@/lib/note-properties";
import { buildNoteToc, rehypeNoteHeadingIds } from "@/lib/note-toc";
import {
  buildWikiLinkMap,
  extractWikiLinkTitles,
  rehypeWikiLinks,
} from "@/lib/wiki-links";

type TestNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: TestNode[];
  position?: { start?: { line?: number } };
};

function textNodes(node: TestNode): TestNode[] {
  const found: TestNode[] = [];
  if (node.type === "text") found.push(node);
  for (const child of node.children ?? []) found.push(...textNodes(child));
  return found;
}

describe("note table of contents", () => {
  it("numbers duplicate headings and ignores fenced code", () => {
    const toc = buildNoteToc(
      [
        "# Hello",
        "## Hello",
        "```md",
        "# Ignored",
        "```",
        "### `Code` & Stuff",
      ].join("\n\n"),
    );

    expect(toc).toEqual([
      { id: "note-heading-hello", level: 1, text: "Hello" },
      { id: "note-heading-hello-2", level: 2, text: "Hello" },
      { id: "note-heading-code-stuff", level: 3, text: "Code & Stuff" },
    ]);
  });

  it("adds the same IDs to rendered headings", () => {
    const tree: TestNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "h2",
          children: [{ type: "text", value: "Hello" }],
        },
        {
          type: "element",
          tagName: "h2",
          children: [{ type: "text", value: "Hello" }],
        },
      ],
    };

    rehypeNoteHeadingIds()(tree);

    expect(
      tree.children?.map((heading) => heading.properties?.id),
    ).toEqual(["note-heading-hello", "note-heading-hello-2"]);
  });
});

describe("find in note", () => {
  it("wraps case-insensitive matches without dropping surrounding text", () => {
    const tree: TestNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          children: [{ type: "text", value: "Needle and a needle" }],
        },
      ],
    };

    rehypeFindMatches("NEEDLE")(tree);

    const children = tree.children?.[0]?.children ?? [];
    const marks = children.filter((child) => child.tagName === "mark");
    expect(marks).toHaveLength(2);
    expect(marks[0].properties?.className).toEqual(["note-find-match"]);
    expect(marks.map((mark) => textNodes(mark)[0]?.value)).toEqual([
      "Needle",
      "needle",
    ]);
    expect(textNodes(tree).map((node) => node.value).join("")).toBe(
      "Needle and a needle",
    );
  });

  it("leaves the tree untouched for an empty query", () => {
    const tree: TestNode = {
      type: "root",
      children: [{ type: "text", value: "Needle" }],
    };
    rehypeFindMatches("  ")(tree);
    expect(tree.children).toEqual([{ type: "text", value: "Needle" }]);
  });
});

describe("markdown checklists", () => {
  it("annotates task inputs with the containing list item's line", () => {
    const tree: TestNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "li",
          position: { start: { line: 4 } },
          children: [
            {
              type: "element",
              tagName: "input",
              properties: { type: "checkbox", checked: false },
            },
          ],
        },
      ],
    };

    rehypeChecklistLines()(tree);

    expect(tree.children?.[0]?.children?.[0]?.properties).toEqual({
      type: "checkbox",
      checked: false,
      dataChecklistLine: 4,
    });
  });

  it("toggles a checked line and preserves CRLF endings", () => {
    const content = "- [ ] first\r\n- [x] second\r\nplain line";
    expect(toggleMarkdownChecklist(content, 1, true)).toBe(
      "- [x] first\r\n- [x] second\r\nplain line",
    );
    expect(toggleMarkdownChecklist(content, 2, false)).toBe(
      "- [ ] first\r\n- [ ] second\r\nplain line",
    );
  });

  it("ignores invalid lines and non-checklist lines", () => {
    const content = "- [ ] first\nplain line";
    expect(toggleMarkdownChecklist(content, 0, true)).toBe(content);
    expect(toggleMarkdownChecklist(content, 9, true)).toBe(content);
    expect(toggleMarkdownChecklist(content, 2, true)).toBe(content);
  });
});

describe("calendar export", () => {
  it("escapes ICS text and keeps all-day dates on their local day", () => {
    const ics = buildCalendarEvent(
      {
        uid: "note-1",
        title: "Plan, review",
        description: "Line one\nLine two",
        startValue: "2026-11-30",
        allDay: true,
      },
      new Date("2026-11-28T00:00:00.000Z"),
    );

    expect(ics).toContain("SUMMARY:Plan\\, review");
    expect(ics).toContain("DESCRIPTION:Line one\\nLine two");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261130");
    expect(ics).toContain("DTEND;VALUE=DATE:20261201");
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toMatch(/END:VCALENDAR\r\n$/);
  });

  it("uses a task's due date and ignores reminder properties", () => {
    const properties = readNoteProperties([
      "type/task",
      "due/2026-11-30T09:30",
      "remind/2026-12-01T10:00",
    ]);
    const ics = noteCalendarEvent(
      { id: "note-1", title: "Review", content: "# Review\nDetails" },
      properties,
    );

    const expected = new Date(2026, 10, 30, 9, 30)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
    expect(ics).toContain(`DTSTART:${expected}`);
    expect(ics).toContain("DESCRIPTION:Review\\nDetails");
  });

  it("returns null when no supported date is stored", () => {
    expect(
      noteCalendarEvent(
        { id: "note-1", title: "Review", content: "" },
        readNoteProperties(["type/task"]),
      ),
    ).toBeNull();
  });
});

describe("wiki links", () => {
  it("extracts unique titles with normalized whitespace", () => {
    expect(
      extractWikiLinkTitles("See [[ Alpha ]] and [[alpha]] plus [[Beta]]."),
    ).toEqual(["Alpha", "Beta"]);
  });

  it("builds a case-insensitive map and rejects unsafe note ids", () => {
    const map = buildWikiLinkMap([
      { id: "note-123", title: "Alpha" },
      { id: "javascript:alert(1)", title: "Unsafe" },
    ]);

    expect(map.alpha).toBe("note-123");
    expect(map.unsafe).toBeUndefined();
  });

  it("turns only resolved references into internal links", () => {
    const tree: TestNode = {
      type: "root",
      children: [
        {
          type: "element",
          tagName: "p",
          children: [
            { type: "text", value: "See [[Alpha]] and [[Missing]]." },
          ],
        },
        {
          type: "element",
          tagName: "code",
          children: [{ type: "text", value: "[[Alpha]]" }],
        },
      ],
    };

    rehypeWikiLinks({ alpha: "note-123" })(tree);

    const links = tree.children?.[0]?.children?.filter(
      (child) => child.tagName === "a",
    );
    expect(links).toHaveLength(1);
    expect(links?.[0].properties).toEqual({
      href: "/notes/note-123",
      className: ["note-wiki-link"],
      dataNoteLink: [""],
    });
    expect(textNodes(links?.[0] ?? { type: "text" })[0]?.value).toBe("Alpha");
    expect(tree.children?.[0]?.children?.some((child) =>
      textNodes(child).some((node) => node.value?.includes("[[Missing]]")),
    )).toBe(true);
    expect(tree.children?.[1]?.children?.[0]?.value).toBe("[[Alpha]]");
  });
});

describe("reading preferences", () => {
  const values = new Map<string, string>();

  beforeEach(() => {
    values.clear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => {
          values.set(key, value);
        },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps focus and scroll state separate for each note", () => {
    writeFocusMode("user-1", "note-a", true);
    writeNoteScroll("user-1", "note-a", 240);
    writeNoteScroll("user-1", "note-b", 80);

    expect(readFocusMode("user-1", "note-a")).toBe(true);
    expect(readFocusMode("user-1", "note-b")).toBe(false);
    expect(readNoteScroll("user-1", "note-a")).toBe(240);
    expect(readNoteScroll("user-1", "note-b")).toBe(80);

    writeFocusMode("user-1", "note-a", false);
    expect(readFocusMode("user-1", "note-a")).toBe(false);
  });

  it("ignores invalid or excessive scroll offsets", () => {
    writeNoteScroll("user-1", "note-a", -10);
    writeNoteScroll("user-1", "note-a", Number.NaN);
    expect(readNoteScroll("user-1", "note-a")).toBeNull();

    writeNoteScroll("user-1", "note-a", 200_000);
    expect(readNoteScroll("user-1", "note-a")).toBe(100_000);
  });
});
