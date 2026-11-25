import { describe, expect, it } from "vitest";

import { noteSchema, noteUpdateSchema } from "@/lib/validations";

describe("note validation", () => {
  it("applies create defaults in one place", () => {
    expect(noteSchema.parse({ title: "Hello" })).toEqual({
      title: "Hello",
      content: "",
      tags: [],
      pinned: false,
    });
  });

  it("does not reapply create defaults to partial updates", () => {
    expect(noteUpdateSchema.parse({ pinned: true })).toEqual({ pinned: true });
    expect(noteUpdateSchema.parse({ content: "New body" })).toEqual({
      content: "New body",
    });
    expect(noteUpdateSchema.parse({ tags: ["work"] })).toEqual({
      tags: ["work"],
    });
  });

  it("rejects an empty patch and invalid values", () => {
    expect(noteUpdateSchema.safeParse({}).success).toBe(false);
    expect(noteUpdateSchema.safeParse({ title: "" }).success).toBe(false);
    expect(noteUpdateSchema.safeParse({ pinned: "yes" }).success).toBe(false);
    expect(noteUpdateSchema.safeParse({ tags: [""] }).success).toBe(false);
  });
});
