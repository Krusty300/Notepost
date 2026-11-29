import { describe, expect, it } from "vitest";

import { rehypeNoteCallouts } from "@/lib/note-callouts";

type Node = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
};

function blockquote(text: string): Node {
  return {
    type: "element",
    tagName: "blockquote",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value: text }],
      },
    ],
  };
}

describe("rehypeNoteCallouts", () => {
  it("annotates GitHub-style callouts and strips the marker from the body", () => {
    const tree = blockquote("[!WARNING] Careful\nWatch the edge.");
    rehypeNoteCallouts()(tree);

    expect(tree.properties).toMatchObject({
      dataNoteCallout: "warning",
      dataNoteCalloutTitle: "Careful",
    });
    expect(tree.children?.[0]?.children?.[0]?.value).toBe("Watch the edge.");
  });

  it("turns details markers into sanitizable details and summary nodes", () => {
    const tree = blockquote("[!DETAILS][+] Behind the scenes\nHidden body.");
    rehypeNoteCallouts()(tree);

    expect(tree.tagName).toBe("details");
    expect(tree.properties).toEqual({ open: true });
    expect(tree.children?.[0]).toMatchObject({
      tagName: "summary",
      children: [{ value: "Behind the scenes" }],
    });
    expect(tree.children?.[1]?.children?.[0]?.value).toBe("Hidden body.");
  });

  it("leaves ordinary blockquotes unchanged", () => {
    const tree = blockquote("Just a quote.");
    rehypeNoteCallouts()(tree);

    expect(tree.tagName).toBe("blockquote");
    expect(tree.properties).toEqual({});
  });
});
