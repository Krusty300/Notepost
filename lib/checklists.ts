/** Guarded Markdown task-list edits used by the note detail preview. */

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  position?: { start?: { line?: number } };
};

/**
 * Sanitization drops source positions, so copy the GFM task-list line number
 * into an allowed data property before the preview is rendered.
 */
export function rehypeChecklistLines() {
  return (tree: unknown) => {
    function visit(node: HastNode, parent?: HastNode) {
      // remark-gfm creates task-list inputs without source positions, so use
      // the containing list item's line when the input itself has none.
      const line =
        typeof node.position?.start?.line === "number"
          ? node.position.start.line
          : parent?.tagName === "li"
            ? parent.position?.start?.line
            : undefined;

      if (
        node.tagName === "input" &&
        node.properties?.type === "checkbox" &&
        typeof line === "number"
      ) {
        node.properties = {
          ...node.properties,
          dataChecklistLine: line,
        };
      }

      for (const child of node.children ?? []) visit(child, node);
    }

    visit(tree as HastNode);
  };
}

export function toggleMarkdownChecklist(
  content: string,
  line: number,
  checked: boolean,
) {
  if (!Number.isInteger(line) || line < 1) return content;

  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(newline);
  const index = line - 1;
  const current = lines[index];
  if (current === undefined) return content;

  const next = current.replace(
    /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/,
    (_match, prefix: string, _state: string, suffix: string) =>
      `${prefix}${checked ? "x" : " "}${suffix}`,
  );
  if (next === current) return content;

  lines[index] = next;
  return lines.join(newline);
}
