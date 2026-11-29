/**
 * Heading utilities shared by the Markdown preview and the note detail tools.
 * The parser and the rehype plugin use the same slug counter, so a TOC entry
 * always points at the heading rendered in the preview.
 */

export type NoteTocItem = {
  id: string;
  level: number;
  text: string;
};

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const HEADING_TAGS = new Map([
  ["h1", 1],
  ["h2", 2],
  ["h3", 3],
]);

export function slugifyHeading(value: string) {
  const slug = value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");

  return slug || "section";
}

function uniqueHeadingId(text: string, counts: Map<string, number>) {
  const slug = slugifyHeading(text);
  const count = (counts.get(slug) ?? 0) + 1;
  counts.set(slug, count);
  return `note-heading-${count === 1 ? slug : `${slug}-${count}`}`;
}

function stripInlineMarkdown(value: string) {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/(?:\*\*|__|~~|\*|_)/g, "")
    .trim();
}

function textOf(node: HastNode): string {
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(textOf).join("");
}

export function buildNoteToc(content: string): NoteTocItem[] {
  const items: NoteTocItem[] = [];
  const counts = new Map<string, number>();
  let inFence = false;

  for (const line of content.split(/\r?\n/)) {
    if (/^\s{0,3}(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const match = /^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;

    const text = stripInlineMarkdown(match[2]);
    if (!text) continue;

    items.push({
      id: uniqueHeadingId(text, counts),
      level: match[1].length,
      text,
    });
  }

  return items;
}

/** Adds stable IDs to rendered headings before sanitization strips attributes. */
export function rehypeNoteHeadingIds() {
  return (tree: unknown) => {
    const counts = new Map<string, number>();

    function visit(node: HastNode) {
      if (!node || typeof node !== "object") return;

      if (node.tagName) {
        const level = HEADING_TAGS.get(node.tagName);
        if (level) {
          const text = textOf(node).trim();
          if (text) {
            node.properties = {
              ...node.properties,
              id: uniqueHeadingId(text, counts),
            };
          }
        }
      }

      for (const child of node.children ?? []) visit(child);
    }

    visit(tree as HastNode);
  };
}
