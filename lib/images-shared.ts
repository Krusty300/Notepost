export const IMAGE_URL_PREFIX = "/api/images/";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export type NoteImageMeta = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: string;
};

export type BackupImage = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  data: string;
  createdAt?: string;
};

export function imageUrl(id: string, token?: string | null) {
  const base = `${IMAGE_URL_PREFIX}${id}`;
  return token ? `${base}?token=${encodeURIComponent(token)}` : base;
}

export function extractImageIds(content: string) {
  const ids = new Set<string>();

  for (const match of content.matchAll(/\/api\/images\/([A-Za-z0-9_-]+)/g)) {
    if (match[1]) ids.add(match[1]);
  }

  return Array.from(ids);
}

export function replaceImageUrls(
  content: string,
  replacer: (id: string) => string | undefined,
) {
  return content.replace(/\/api\/images\/([A-Za-z0-9_-]+)/g, (match, id) => {
    const replacement = replacer(id);
    return replacement ?? match;
  });
}

export function withImageToken(content: string, token: string | null) {
  if (!token) return content;

  return replaceImageUrls(
    content,
    (id) => `${IMAGE_URL_PREFIX}${id}?token=${encodeURIComponent(token)}`,
  );
}

export function remapImageReferences(
  content: string,
  ids: Record<string, string>,
) {
  return replaceImageUrls(content, (id) =>
    ids[id] ? imageUrl(ids[id]) : undefined,
  );
}

export function safeImageName(name: string) {
  const cleaned = name
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 120);

  return cleaned || "image";
}

export function backupImageFileName(image: { id: string; name: string }) {
  const name = safeImageName(image.name)
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "image";

  return `${image.id}-${name}`;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type ImageReferenceSpan = {
  start: number;
  text: string;
};

function imageTarget(imageId: string) {
  // Require an id boundary so removing `img` cannot touch `/api/images/img2`.
  return `${escapeRegExp(`${IMAGE_URL_PREFIX}${imageId}`)}(?![A-Za-z0-9_-])`;
}

function imageMarkdownPattern(imageId: string) {
  return new RegExp(
    `!\\[((?:\\\\.|[^\\\\\\]\\n])*)\\]\\(([^)\\n]*${imageTarget(imageId)}[^)\\n]*)\\)`,
    "g",
  );
}

function escapeAlt(alt: string) {
  return alt
    .replace(/\\/g, "\\\\")
    .replace(/\[/g, "\\[")
    .replace(/\]/g, "\\]")
    .replace(/[\r\n]+/g, " ");
}

function unescapeAlt(alt: string) {
  return alt.replace(/\\([\\\[\]])/g, "$1");
}

/** Find the exact text ranges that reference an image, without normalizing the note. */
export function findImageReferenceSpans(content: string, imageId: string) {
  const target = imageTarget(imageId);
  const patterns = [
    new RegExp(
      `!\\[(?:\\\\.|[^\\\\\\]\\n])*\\]\\([^)\\n]*${target}[^)\\n]*\\)`,
      "g",
    ),
    new RegExp(
      `\\[(?:\\\\.|[^\\\\\\]\\n])*\\]\\([^)\\n]*${target}[^)\\n]*\\)`,
      "g",
    ),
    new RegExp(`<?[^\\s<>]*${target}[^\\s<>]*>?`, "g"),
  ];
  const spans: ImageReferenceSpan[] = [];

  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      if (typeof match.index !== "number") continue;
      const start = match.index;
      const end = start + match[0].length;
      const overlaps = spans.some(
        (span) => start < span.start + span.text.length && end > span.start,
      );
      if (!overlaps) spans.push({ start, text: match[0] });
    }
  }

  return spans.sort((a, b) => a.start - b.start);
}

export function removeImageSpans(content: string, spans: ImageReferenceSpan[]) {
  let next = content;
  for (const span of [...spans].sort((a, b) => b.start - a.start)) {
    if (span.start < 0 || span.start >= next.length) continue;
    const end = Math.min(span.start + span.text.length, next.length);
    next = next.slice(0, span.start) + next.slice(end);
  }
  return next;
}

export function restoreImageSpans(content: string, spans: ImageReferenceSpan[]) {
  let next = content;
  // Insert in the original order: after earlier spans are restored, the
  // string is long enough for every later span's original index again.
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const start = Math.min(Math.max(span.start, 0), next.length);
    next = next.slice(0, start) + span.text + next.slice(start);
  }
  return next;
}

export function getImageAlt(content: string, imageId: string) {
  for (const match of content.matchAll(imageMarkdownPattern(imageId))) {
    return unescapeAlt(match[1] ?? "");
  }
  return "";
}

export function setImageAlt(content: string, imageId: string, alt: string) {
  const escaped = escapeAlt(alt);
  return content.replace(
    imageMarkdownPattern(imageId),
    (_match, _alt: string, url: string) => `![${escaped}](${url})`,
  );
}

export function stripImageReferences(content: string, imageId: string) {
  // Use the same exact-span logic as staged editor removals. Do not normalize
  // whitespace or trim: removing one attachment should not rewrite the rest.
  return removeImageSpans(content, findImageReferenceSpans(content, imageId));
}

export function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
