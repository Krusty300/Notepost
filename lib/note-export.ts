/** Client-side export helpers shared by the note detail actions. */

import { strToU8, zipSync } from "fflate";

import {
  backupImageFileName,
  extractImageIds,
  imageUrl,
  replaceImageUrls,
  type NoteImageMeta,
} from "@/lib/images-shared";
import { markdownFileName, noteToMarkdown } from "@/lib/notes-files";
import type { Note } from "@/lib/notes-shared";

export type EmbeddedImage = {
  src: string;
  alt: string;
};

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Readable fallback for plain-text copy when a rendered preview is unavailable. */
export function markdownToPlainText(content: string) {
  return content
    .replace(/```[\w+#.-]*\r?\n?/g, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s{0,3}>\s?/gm, "")
    .replace(/(\*\*|__|\*|_|~~|`)/g, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/\r\n/g, "\n")
    .trim();
}

export async function imageDataUrl(id: string) {
  const response = await fetch(imageUrl(id));
  if (!response.ok) throw new Error(`Could not load image ${id}.`);
  const blob = await response.blob();

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read image ${id}.`));
    reader.readAsDataURL(blob);
  });
}

export function noteToHtml(
  note: Note,
  bodyHtml: string,
  images: EmbeddedImage[],
) {
  const title = escapeHtml(note.title || "Untitled note");
  const tags = note.tags
    .map((tag) => `<li>${escapeHtml(tag)}</li>`)
    .join("");
  const gallery = images
    .map(
      (image, index) => `
      <figure>
        <img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt || `Image ${index + 1}`)}" />
        ${image.alt ? `<figcaption>${escapeHtml(image.alt)}</figcaption>` : ""}
      </figure>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="generator" content="Notepost" />
<title>${title}</title>
<style>
  :root { color-scheme: light dark; }
  body { max-width: 52rem; margin: 2.5rem auto; padding: 0 1.25rem; font: 16px/1.65 system-ui, sans-serif; }
  h1 { line-height: 1.2; }
  .meta { color: #64748b; font-size: 0.85rem; }
  img, pre { max-width: 100%; }
  pre { overflow-x: auto; padding: 0.85rem; border-radius: 0.5rem; background: #f1f5f9; }
  figure { margin: 1.5rem 0; }
  figure img { border-radius: 0.5rem; }
  figcaption { color: #64748b; font-size: 0.8rem; }
  @media (prefers-color-scheme: dark) {
    body { color: #e2e8f0; }
    .meta, figcaption { color: #94a3b8; }
    pre { background: #1e293b; }
  }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
<article>
<h1>${title}</h1>
<p class="meta">Exported from Notepost · ${escapeHtml(note.updatedAt)}</p>
${tags ? `<p class="meta">Tags: ${escapeHtml(note.tags.join(", "))}</p>` : ""}
<main class="markdown-preview">${bodyHtml}</main>
${gallery ? `<section><h2>Images</h2>${gallery}</section>` : ""}
</article>
</body>
</html>`;
}

/** Builds a note-specific ZIP with its Markdown and referenced images. */
export async function buildNoteArchive(note: Note) {
  const files: Record<string, Uint8Array> = {};
  const imagePaths: Record<string, string> = {};
  const ids = extractImageIds(note.content);

  let images: NoteImageMeta[] = [];
  try {
    const response = await fetch("/api/images");
    if (response.ok) {
      const payload = (await response.json()) as { images?: NoteImageMeta[] };
      images = payload.images ?? [];
    }
  } catch {
    // Fall back to generic names when the image index cannot be loaded.
  }

  const byId = new Map(images.map((image) => [image.id, image]));

  for (const id of ids) {
    const image =
      byId.get(id) ??
      ({ id, name: `image-${id}`, mimeType: "application/octet-stream" } as NoteImageMeta);
    const path = `images/${backupImageFileName(image)}`;

    try {
      const response = await fetch(imageUrl(id));
      if (!response.ok) continue;
      files[path] = new Uint8Array(await response.arrayBuffer());
      imagePaths[id] = path;
    } catch {
      // Keep the original URL in the Markdown if one image cannot be fetched.
    }
  }

  files[`notes/${markdownFileName(note.title, new Set())}`] = strToU8(
    noteToMarkdown({
      ...note,
      content: replaceImageUrls(note.content, (id) => imagePaths[id]),
    }),
  );

  return zipSync(files, { level: 6 });
}
