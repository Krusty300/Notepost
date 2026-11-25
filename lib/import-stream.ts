import type { ImportConflictStrategy } from "@/lib/import-conflicts";
import type { BackupImage } from "@/lib/images-shared";
import type { ImportedNote } from "@/lib/notes-files";

export type StreamImportMeta = {
  mode: "merge" | "replace";
  conflictStrategy: ImportConflictStrategy;
  notebooks?: string[];
};

export type StreamImportHeader = StreamImportMeta & {
  noteCount: number;
  imageCount: number;
};

export type StreamImportRecord =
  | ({ type: "meta" } & StreamImportHeader)
  | { type: "image"; image: BackupImage }
  | { type: "note"; note: ImportedNote }
  | { type: "end" };

const MAX_LINE_BYTES = 16 * 1024 * 1024;

/**
 * NDJSON request body: one header line, image lines, note lines, then an end
 * line. Images come first so notes can reference their imported IDs while the
 * server applies each note in small batches.
 */
export function encodeImportStream(
  meta: StreamImportMeta,
  images: BackupImage[],
  notes: ImportedNote[],
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const lines: StreamImportRecord[] = [
    {
      type: "meta",
      ...meta,
      notebooks: meta.notebooks ?? [],
      noteCount: notes.length,
      imageCount: images.length,
    },
    ...images.map((image) => ({ type: "image" as const, image })),
    ...notes.map((note) => ({ type: "note" as const, note })),
    { type: "end" },
  ];
  let index = 0;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index >= lines.length) {
        controller.close();
        return;
      }

      const line = lines[index];
      index += 1;
      controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
    },
  });
}

export async function* readJsonLines(
  body: ReadableStream<Uint8Array> | null,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  if (!body) return;

  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const takeLine = (): string | null => {
    const newline = buffer.indexOf("\n");
    if (newline === -1) return null;
    const line = buffer.slice(0, newline).replace(/\r$/, "");
    buffer = buffer.slice(newline + 1);
    return line;
  };

  try {
    for (;;) {
      if (signal?.aborted) throw new Error("Import was cancelled.");
      const { value, done } = await reader.read();

      if (done) {
        buffer += decoder.decode();
        const rest = buffer.trim();
        if (rest) yield rest;
        break;
      }

      buffer += decoder.decode(value, { stream: true });

      for (;;) {
        const line = takeLine();
        if (line === null) break;
        if (line.length > MAX_LINE_BYTES) {
          throw new Error("An import record is too large.");
        }
        if (line.trim()) yield line;
      }

      if (buffer.length > MAX_LINE_BYTES) {
        throw new Error("An import record is too large.");
      }
    }
  } finally {
    reader.releaseLock();
  }
}
