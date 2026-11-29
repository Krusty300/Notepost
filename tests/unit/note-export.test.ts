import { describe, expect, it } from "vitest";

import {
  escapeHtml,
  markdownToPlainText,
  noteToHtml,
} from "@/lib/note-export";
import type { Note } from "@/lib/notes-shared";

const note: Note = {
  id: "note-1",
  title: "Export <test>",
  content: "Hello **world**",
  tags: ["one", "two"],
  pinned: false,
  notebookId: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
};

describe("note export helpers", () => {
  it("escapes HTML in exported documents", () => {
    expect(escapeHtml(`<img src="x" onerror="boom">`)).toBe(
      "&lt;img src=&quot;x&quot; onerror=&quot;boom&quot;&gt;",
    );
  });

  it("strips markdown syntax for plain-text copy", () => {
    expect(
      markdownToPlainText(
        "# Heading\n\nHello **world** with [link](https://example.com).",
      ),
    ).toBe("Heading\n\nHello world with link.");
  });

  it("embeds images into standalone HTML", () => {
    const html = noteToHtml(note, "<p>Hello</p>", [
      { src: "data:image/png;base64,AAAA", alt: "Cover" },
    ]);

    expect(html).toContain("<title>Export &lt;test&gt;</title>");
    expect(html).toContain("<p>Hello</p>");
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain("<figcaption>Cover</figcaption>");
  });
});
