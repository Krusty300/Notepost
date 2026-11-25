import { describe, expect, it } from "vitest";

import {
  applyTagEdit,
  hasTag,
  normalizeTagValue,
  parseTagInput,
  sameTag,
} from "@/lib/tag-manager";
import { tagEditSchema } from "@/lib/validations";

describe("tag manager helpers", () => {
  it("normalizes leading hashes and surrounding whitespace", () => {
    expect(normalizeTagValue("  ##Work  ")).toBe("Work");
    expect(sameTag("Work", "work")).toBe(true);
    expect(hasTag(["home", "Work"], "work")).toBe(true);
  });

  it("renames a tag across notes without losing unrelated tags", () => {
    expect(applyTagEdit(["work", "ideas"], "work", "focus")).toEqual([
      "focus",
      "ideas",
    ]);
    expect(applyTagEdit(["home", "ideas"], "work", "focus")).toEqual([
      "home",
      "ideas",
    ]);
  });

  it("merges into an existing tag and removes duplicates", () => {
    expect(applyTagEdit(["work", "Work", "home"], "work", "Work")).toEqual([
      "Work",
      "home",
    ]);
    expect(applyTagEdit(["Work", "home", "work"], "work", "Work")).toEqual([
      "Work",
      "home",
    ]);
  });

  it("supports case-only renames", () => {
    expect(applyTagEdit(["work", "home"], "work", "Work")).toEqual([
      "Work",
      "home",
    ]);
  });

  it("caps rewritten tags at ten", () => {
    const tags = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"];
    expect(applyTagEdit(tags, "k", "renamed")).toHaveLength(10);
  });

  it("parses comma-separated tag input consistently", () => {
    expect(parseTagInput("work, #ideas, work, , reading")).toEqual([
      "work",
      "ideas",
      "reading",
    ]);
  });
});

describe("tag edit validation", () => {
  it("normalizes and accepts valid edits", () => {
    expect(tagEditSchema.parse({ mode: "rename", source: " #work ", target: "#focus" })).toEqual({
      mode: "rename",
      source: "work",
      target: "focus",
    });
  });

  it("rejects empty or oversized tags", () => {
    expect(
      tagEditSchema.safeParse({ mode: "merge", source: "###", target: "focus" })
        .success,
    ).toBe(false);
    expect(
      tagEditSchema.safeParse({ mode: "rename", source: "work", target: "x".repeat(31) })
        .success,
    ).toBe(false);
  });
});
