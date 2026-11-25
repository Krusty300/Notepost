import { describe, expect, it } from "vitest";

import {
  noteSchema,
  noteUpdateSchema,
  notebookNameSchema,
} from "@/lib/validations";

describe("note validation", () => {
  it("applies create defaults in one place", () => {
    expect(noteSchema.parse({ title: "Hello" })).toEqual({
      title: "Hello",
      content: "",
      tags: [],
      pinned: false,
      notebookId: null,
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

  it("accepts notebook moves including unassigning", () => {
    expect(noteUpdateSchema.parse({ notebookId: "notebook-1" })).toEqual({
      notebookId: "notebook-1",
    });
    expect(noteUpdateSchema.parse({ notebookId: null })).toEqual({
      notebookId: null,
    });
  });
});

describe("notebook validation", () => {
  it("normalizes names and rejects empty or oversized names", () => {
    expect(notebookNameSchema.parse("  Work   notes  ")).toBe("Work notes");
    expect(notebookNameSchema.safeParse("   ").success).toBe(false);
    expect(notebookNameSchema.safeParse("x".repeat(61)).success).toBe(false);
  });
});
