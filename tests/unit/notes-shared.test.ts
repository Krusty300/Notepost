import { describe, expect, it } from "vitest";

import { formatExactDate, formatRelativeDate } from "@/lib/notes-shared";

describe("date display", () => {
  it("formats exact timestamps independently of the host locale", () => {
    expect(formatExactDate("2026-06-15T18:00:00.000Z")).toBe(
      "Jun 15, 2026, 6:00:00 PM",
    );
    expect(formatExactDate(new Date("2026-06-15T18:00:00.000Z"))).toBe(
      "Jun 15, 2026, 6:00:00 PM",
    );
    expect(formatExactDate("not-a-date")).toBe("unknown date");
  });

  it("uses the deterministic exact format for older relative dates", () => {
    expect(formatRelativeDate("2020-01-01T00:00:00.000Z")).toBe(
      "Jan 1, 2020, 12:00:00 AM",
    );
  });
});
