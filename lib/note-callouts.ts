/**
 * Pre-sanitize transforms for GitHub-style callouts and safe collapsible
 * sections. Raw HTML is never parsed; authors use blockquote conventions and
 * this plugin emits only the small allowed HAST subtree.
 */

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

export const CALLOUT_KINDS = ["note", "warning", "tip"] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

export const CALLOUT_LABELS: Record<CalloutKind, string> = {
  note: "Note",
  warning: "Warning",
  tip: "Tip",
};

const CALLOUT_PATTERN = /^\s*\[!(NOTE|WARNING|TIP)\](?:[ \t]+([^\r\n]*))?\r?\n?/i;
const DETAILS_PATTERN =
  /^\s*\[!DETAILS\](?:\[([+-])\]|([+-]))?(?:[ \t]+([^\r\n]*))?\r?\n?/i;

function firstTextNode(node: HastNode): HastNode | undefined {
  if (node.type === "text") return node;
  for (const child of node.children ?? []) {
    const found = firstTextNode(child);
    if (found) return found;
  }
  return undefined;
}

function firstParagraph(node: HastNode): HastNode | undefined {
  return node.children?.find((child) => child.tagName === "p");
}

function stripLeadingNewline(value: string) {
  return value.replace(/^\r?\n/, "");
}

/**
 * Turns `> [!NOTE]`, `> [!WARNING]`, and `> [!TIP]` blockquotes into annotated
 * callouts, and `> [!DETAILS][+|-] Title` blockquotes into `<details>` nodes.
 * Annotations are added before `rehype-sanitize`, which keeps only the explicit
 * attributes listed in the preview schema.
 */
export function rehypeNoteCallouts() {
  return (tree: unknown) => {
    function visit(node: HastNode) {
      if (node.tagName === "blockquote") {
        const paragraph = firstParagraph(node);
        const textNode = paragraph ? firstTextNode(paragraph) : undefined;
        const raw = textNode?.value;

        if (typeof raw === "string") {
          const callout = CALLOUT_PATTERN.exec(raw);
          const details = callout ? null : DETAILS_PATTERN.exec(raw);

          if (callout) {
            const kind = callout[1].toLowerCase() as CalloutKind;
            node.properties = {
              ...node.properties,
              dataNoteCallout: kind,
              dataNoteCalloutTitle:
                callout[2]?.trim() || CALLOUT_LABELS[kind],
            };
            textNode!.value = stripLeadingNewline(raw.slice(callout[0].length));
          } else if (details) {
            const flag = details[1] ?? details[2];
            const title = details[3]?.trim() || "Details";
            const summary: HastNode = {
              type: "element",
              tagName: "summary",
              properties: {},
              children: [{ type: "text", value: title }],
            };
            textNode!.value = stripLeadingNewline(raw.slice(details[0].length));

            node.tagName = "details";
            node.properties = flag === "+" ? { open: true } : {};
            node.children = [summary, ...(node.children ?? [])];
          }
        }
      }

      for (const child of node.children ?? []) visit(child);
    }

    visit(tree as HastNode);
  };
}
