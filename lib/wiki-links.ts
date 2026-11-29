/**
 * Deliberate, internal-only `[[Note title]]` links.
 *
 * The server resolves titles to note IDs and passes a small map to the
 * preview. The rehype plugin only ever emits relative `/notes/<id>` links for
 * titles in that map; unresolved references stay as literal text and can
 * never turn into external URLs.
 */

const MAX_WIKI_TITLES = 40;
const SAFE_ID = /^[A-Za-z0-9_-]+$/;

type HastNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
};

export type WikiLinkTarget = {
  id: string;
  title: string;
};

export type WikiLinkMap = Record<string, string>;

export function normalizeWikiTitle(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function wikiLinkKey(value: string) {
  return normalizeWikiTitle(value).toLocaleLowerCase();
}

function wikiMatches(value: string) {
  return value.matchAll(/\[\[([^\[\]\r\n]{1,120})\]\]/g);
}

export function extractWikiLinkTitles(content: string): string[] {
  const titles: string[] = [];
  const seen = new Set<string>();

  for (const match of wikiMatches(content)) {
    const title = normalizeWikiTitle(match[1]);
    const key = wikiLinkKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    titles.push(title);
    if (titles.length >= MAX_WIKI_TITLES) break;
  }

  return titles;
}

/** Case-insensitive title lookup used by both the preview and backlinks. */
export function buildWikiLinkMap(targets: WikiLinkTarget[]): WikiLinkMap {
  const map: WikiLinkMap = {};
  for (const target of targets) {
    if (!SAFE_ID.test(target.id)) continue;
    map[wikiLinkKey(target.title)] = target.id;
  }
  return map;
}

function linkNode(label: string, id: string): HastNode {
  return {
    type: "element",
    tagName: "a",
    properties: {
      href: `/notes/${id}`,
      className: ["note-wiki-link"],
      dataNoteLink: [""],
    },
    children: [{ type: "text", value: label }],
  };
}

function splitText(value: string, map: WikiLinkMap): HastNode[] | null {
  const next: HastNode[] = [];
  let from = 0;
  let replaced = false;

  for (const match of wikiMatches(value)) {
    const index = match.index ?? 0;
    const label = normalizeWikiTitle(match[1]);
    const id = map[wikiLinkKey(label)];
    if (!id) continue;

    if (index > from) {
      next.push({ type: "text", value: value.slice(from, index) });
    }
    next.push(linkNode(label, id));
    from = index + match[0].length;
    replaced = true;
  }

  if (!replaced) return null;
  if (from < value.length) next.push({ type: "text", value: value.slice(from) });
  return next;
}

const SKIP_TAGS = new Set(["a", "code", "pre", "script", "style"]);

/** Rehype plugin that turns resolved wiki references into internal links. */
export function rehypeWikiLinks(map: WikiLinkMap) {
  const keys = Object.keys(map);
  if (keys.length === 0) return () => {};

  return (tree: unknown) => {
    function processChildren(parent: HastNode) {
      if (!parent.children?.length) return;

      const next: HastNode[] = [];
      for (const child of parent.children) {
        if (
          child.type === "text" &&
          typeof child.value === "string" &&
          child.value.includes("[[")
        ) {
          const parts = splitText(child.value, map);
          if (parts) {
            next.push(...parts);
            continue;
          }
        }

        if (
          child.tagName &&
          !SKIP_TAGS.has(child.tagName) &&
          child.children?.length
        ) {
          processChildren(child);
        }
        next.push(child);
      }
      parent.children = next;
    }

    processChildren(tree as HastNode);
  };
}
