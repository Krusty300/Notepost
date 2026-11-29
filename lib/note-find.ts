/** Rehype plugin that wraps rendered text matches for find-in-note. */

const MAX_MARKS = 500;

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

const SKIP_TAGS = new Set(["script", "style"]);

function markNode(value: string): HastNode {
  return {
    type: "element",
    tagName: "mark",
    properties: {
      className: ["note-find-match"],
      dataNoteFindMatch: [""],
    },
    children: [{ type: "text", value }],
  };
}

function splitText(value: string, needle: string): HastNode[] | null {
  const haystack = value.toLocaleLowerCase();
  const result: HastNode[] = [];
  let from = 0;
  let index = haystack.indexOf(needle, from);
  let marks = 0;

  if (index < 0) return null;

  while (index >= 0) {
    if (index > from) {
      result.push({ type: "text", value: value.slice(from, index) });
    }
    if (marks >= MAX_MARKS) {
      result.push({ type: "text", value: value.slice(index) });
      return result;
    }
    result.push(markNode(value.slice(index, index + needle.length)));
    marks += 1;
    from = index + needle.length;
    index = haystack.indexOf(needle, from);
  }

  if (from < value.length) {
    result.push({ type: "text", value: value.slice(from) });
  }
  return result;
}

export function rehypeFindMatches(query: string) {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return () => {};

  return (tree: unknown) => {
    function processChildren(parent: HastNode) {
      if (!parent.children?.length) return;

      const next: HastNode[] = [];
      for (const child of parent.children) {
        if (
          child.type === "text" &&
          typeof child.value === "string" &&
          child.value
        ) {
          const parts = splitText(child.value, needle);
          if (parts) {
            next.push(...parts);
            continue;
          }
        }
        if (child.tagName && !SKIP_TAGS.has(child.tagName)) {
          processChildren(child);
        }
        next.push(child);
      }
      parent.children = next;
    }

    processChildren(tree as HastNode);
  };
}
