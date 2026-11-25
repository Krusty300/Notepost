import { describe, expect, it } from "vitest";

import {
  base64ToBytes,
  extractImageIds,
  remapImageReferences,
  safeImageName,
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

  it("sanitizes uploaded file names and decodes base64", () => {
    expect(safeImageName("C:\\fake\\path\\photo.png")).toBe("photo.png");
    expect(Array.from(base64ToBytes("AAEC"))).toEqual([0, 1, 2]);
  });
});
