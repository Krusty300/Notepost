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

export function stripImageReferences(content: string, imageId: string) {
  const target = escapeRegExp(`${IMAGE_URL_PREFIX}${imageId}`);
  // Match the image URL rather than a bare id, and keep each match on one
  // line, so unrelated text is preserved when an image is removed.
  const patterns = [
    new RegExp(`!\\[[^\\]\\n]*\\]\\([^)\\n]*${target}[^)\\n]*\\)`, "g"),
    new RegExp(`\\[[^\\]\\n]*\\]\\([^)\\n]*${target}[^)\\n]*\\)`, "g"),
    new RegExp(`<?[^\\s<>]*${target}[^\\s<>]*>?`, "g"),
  ];

  return patterns
    .reduce((value, pattern) => value.replace(pattern, ""), content)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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
