import { describe, expect, it } from "vitest";

import {
  base64ToBytes,
  extractImageIds,
  findImageReferenceSpans,
  getImageAlt,
  remapImageReferences,
  removeImageSpans,
  restoreImageSpans,
  safeImageName,
  setImageAlt,
  stripImageReferences,
  withImageToken,
} from "@/lib/images-shared";

const IMAGE_ID = "cmwvaom9s00018w9zrv1dbteo";

describe("image reference helpers", () => {
  it("extracts unique image ids from plain and tokenized URLs", () => {
    const content = [
      `![one](/api/images/${IMAGE_ID})`,
      `[two](/api/images/${IMAGE_ID}?token=abc)`,
      "/api/images/other-image",
    ].join("\n");

    expect(extractImageIds(content)).toEqual([IMAGE_ID, "other-image"]);
  });

  it("adds tokens to every image URL and remaps ids", () => {
    const content = `![pic](/api/images/${IMAGE_ID})`;
    expect(withImageToken(content, "a b")).toContain(
      `/api/images/${IMAGE_ID}?token=a%20b`,
    );
    expect(
      remapImageReferences(content, { [IMAGE_ID]: "new-image-id" }),
    ).toBe("![pic](/api/images/new-image-id)");
  });

  it("strips only the requested image reference", () => {
    const content = [
      "Keep this paragraph",
      `![pic](/api/images/${IMAGE_ID})`,
      `Mention ${IMAGE_ID} in plain text and [site](https://example.com).`,
      `Raw /api/images/${IMAGE_ID}?token=abc is removed.`,
    ].join("\n");

    const result = stripImageReferences(content, IMAGE_ID);

    expect(result).toContain("Keep this paragraph");
    expect(result).toContain(`Mention ${IMAGE_ID} in plain text`);
    expect(result).toContain("[site](https://example.com)");
    expect(result).not.toContain(`/api/images/${IMAGE_ID}`);
  });

  it("does not confuse image ids that share a prefix", () => {
    const content = [
      "![short](/api/images/img)",
      "![long](/api/images/img2)",
    ].join("\n");

    expect(getImageAlt(content, "img")).toBe("short");
    expect(getImageAlt(content, "img2")).toBe("long");
    expect(stripImageReferences(content, "img")).toBe(
      "\n![long](/api/images/img2)",
    );
    expect(stripImageReferences(content, "img2")).toBe(
      "![short](/api/images/img)\n",
    );
  });

  it("preserves unrelated whitespace when removing a reference", () => {
    const content = `Intro  \n\n![pic](/api/images/${IMAGE_ID})\n\n  Outro  `;

    expect(stripImageReferences(content, IMAGE_ID)).toBe(
      "Intro  \n\n\n\n  Outro  ",
    );
  });

  it("sanitizes uploaded file names and decodes base64", () => {
    expect(safeImageName("C:\\fake\\path\\photo.png")).toBe("photo.png");
    expect(Array.from(base64ToBytes("AAEC"))).toEqual([0, 1, 2]);
  });
});

describe("staged image removals", () => {
  const otherId = "other-image";

  it("removes only the exact spans for the requested image", () => {
    const reference = `![pixel](/api/images/${IMAGE_ID})`;
    const content = [
      "Keep this paragraph",
      reference,
      `Raw /api/images/${IMAGE_ID}?token=abc is part of the same reference.`,
      `![other](/api/images/${otherId})`,
    ].join("\n");
    const spans = findImageReferenceSpans(content, IMAGE_ID);

    expect(spans).toHaveLength(2);
    const staged = removeImageSpans(content, spans);
    expect(staged).toContain("Keep this paragraph");
    expect(staged).toContain(`![other](/api/images/${otherId})`);
    expect(staged).not.toContain(`/api/images/${IMAGE_ID}`);
    expect(restoreImageSpans(staged, spans)).toBe(content);
  });

  it("restores multiple removals at their original positions", () => {
    const first = `![first](/api/images/${IMAGE_ID})`;
    const second = `![second](/api/images/${otherId})`;
    const content = `A${first}B${second}C`;
    const spans = [
      ...findImageReferenceSpans(content, IMAGE_ID),
      ...findImageReferenceSpans(content, otherId),
    ];

    expect(removeImageSpans(content, spans)).toBe("ABC");
    expect(restoreImageSpans("ABC", spans)).toBe(content);
  });

  it("reads and writes alt text without touching other images", () => {
    const content = [
      `![pixel](/api/images/${IMAGE_ID})`,
      `![keep](/api/images/${otherId})`,
    ].join("\n");
    const alt = "A [bracketed] \\ path";

    expect(getImageAlt(content, IMAGE_ID)).toBe("pixel");
    const updated = setImageAlt(content, IMAGE_ID, alt);
    expect(getImageAlt(updated, IMAGE_ID)).toBe(alt);
    expect(getImageAlt(updated, otherId)).toBe("keep");
    expect(updated).toContain(`![keep](/api/images/${otherId})`);
  });
});
