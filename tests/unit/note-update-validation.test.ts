import { describe, expect, it } from "vitest";

import { noteUpdateSchema } from "@/lib/validations";

describe("noteUpdateSchema", () => {
  it("accepts an optimistic-concurrency guard alongside a real update", () => {
    expect(
      noteUpdateSchema.safeParse({
        content: "- [x] done",
        expectedUpdatedAt: "2026-11-28T10:00:00.000Z",
      }).success,
    ).toBe(true);
  });

  it("rejects a guard without an update or with an invalid timestamp", () => {
    expect(
      noteUpdateSchema.safeParse({
        expectedUpdatedAt: "2026-11-28T10:00:00.000Z",
      }).success,
    ).toBe(false);
    expect(
      noteUpdateSchema.safeParse({
        content: "next",
        expectedUpdatedAt: "yesterday",
      }).success,
    ).toBe(false);
  });

  it("keeps partial updates from clearing omitted fields", () => {
    const parsed = noteUpdateSchema.parse({ pinned: true });
    expect(parsed).toEqual({ pinned: true });
  });
});
