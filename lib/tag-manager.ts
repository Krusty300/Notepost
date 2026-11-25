export type TagEditMode = "rename" | "merge";

export const MAX_TAGS_PER_NOTE = 10;
export const MAX_TAG_LENGTH = 30;

export function normalizeTagValue(value: string) {
  return value.trim().replace(/^#+/, "").trim();
}

export function tagKey(value: string) {
  return normalizeTagValue(value).toLocaleLowerCase();
}

export function sameTag(left: string, right: string) {
  return tagKey(left) === tagKey(right);
}

export function hasTag(tags: string[], value: string) {
  const key = tagKey(value);
  return tags.some((tag) => tagKey(tag) === key);
}

/**
 * Rewrite every occurrence of `source` to `target`, collapsing case-insensitive
 * duplicates. The first occurrence of a key wins, so a merge into an existing
 * tag keeps that tag's spelling.
 */
export function applyTagEdit(
  tags: string[],
  source: string,
  target: string,
): string[] {
  const sourceKey = tagKey(source);
  const targetKey = tagKey(target);

  if (!sourceKey || !targetKey) return tags;

  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of tags) {
    const isSource = tagKey(tag) === sourceKey;
    const next = isSource ? target : tag;
    const nextKey = tagKey(next);

    if (!nextKey || seen.has(nextKey)) continue;
    seen.add(nextKey);
    result.push(next);
  }

  return result.slice(0, MAX_TAGS_PER_NOTE);
}

export function parseTagInput(value: string) {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of value.split(",")) {
    const tag = normalizeTagValue(part);
    const key = tagKey(tag);

    if (!tag || seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }

  return result.slice(0, MAX_TAGS_PER_NOTE);
}
