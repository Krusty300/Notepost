import { describe, expect, it } from "vitest";

import { encodeImportStream, readJsonLines } from "@/lib/import-stream";

async function collect(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }

  return `${text}${decoder.decode()}`;
}

describe("streaming import format", () => {
  it("encodes a header, images, notes, and an end record", async () => {
    const stream = encodeImportStream(
      { mode: "merge", conflictStrategy: "skip" },
      [
        {
          id: "pixel",
          name: "pixel.png",
          mimeType: "image/png",
          size: 1,
          data: "AQ==",
        },
      ],
      [{ title: "From stream", content: "Body", tags: [], pinned: false }],
    );

    const lines = (await collect(stream)).trim().split("\n");
    expect(lines).toHaveLength(4);
    expect(JSON.parse(lines[0])).toMatchObject({
      type: "meta",
      mode: "merge",
      conflictStrategy: "skip",
      noteCount: 1,
      imageCount: 1,
    });
    expect(JSON.parse(lines[1])).toMatchObject({
      type: "image",
      image: { id: "pixel" },
    });
    expect(JSON.parse(lines[2])).toMatchObject({
      type: "note",
      note: { title: "From stream" },
    });
    expect(JSON.parse(lines[3])).toEqual({ type: "end" });
  });

  it("reads JSON lines split across chunks", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"a":1}\r\n{"b":'));
        controller.enqueue(encoder.encode("2}\n"));
        controller.close();
      },
    });

    const records: unknown[] = [];
    for await (const line of readJsonLines(body)) {
      records.push(JSON.parse(line));
    }

    expect(records).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it("reads a final record without a trailing newline", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"done":true}'));
        controller.close();
      },
    });

    const records: unknown[] = [];
    for await (const line of readJsonLines(body)) {
      records.push(JSON.parse(line));
    }

    expect(records).toEqual([{ done: true }]);
  });
});
