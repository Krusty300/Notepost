import { describe, expect, it } from "vitest";

import {
  decodeOccurrence,
  encodeOccurrence,
  isValidOccurrence,
} from "@/lib/occurrence-codes";
import {
  readNoteProperties,
  writePropertyTags,
} from "@/lib/note-properties";
import {
  currentOccurrence,
  moveOccurrence,
  nextOccurrence,
  occurrenceKey,
  skipOccurrence,
  snoozeWithHistory,
} from "@/lib/reminder-scheduling";

const now = new Date(2026, 10, 29, 12, 0, 0);
const tags = (value: string) => ["type/reminder", `remind/${value}`];

describe("occurrence encoding", () => {
  it("round-trips timed and all-day occurrences", () => {
    for (const value of ["2026-11-29T11:55", "2026-12-04", "2027-03-14"]) {
      const code = encodeOccurrence(value);
      expect(code).toBeTruthy();
      expect(code!.length).toBeLessThan(12);
      expect(decodeOccurrence(code!)).toBe(value);
      expect(isValidOccurrence(value)).toBe(true);
    }
  });

  it("produces short, unique delivery keys", () => {
    expect(occurrenceKey("2026-11-29T11:55")).toBe(
      encodeOccurrence("2026-11-29T11:55"),
    );
  });
});

describe("recurrence exceptions", () => {
  it("hides a skipped occurrence", () => {
    const next = skipOccurrence(tags("2026-11-29T11:55"), "2026-11-29T11:55");
    expect(next).toContain(`skip/${encodeOccurrence("2026-11-29T11:55")}`);
    expect(
      currentOccurrence(readNoteProperties(next), now, 30),
    ).toBeNull();
  });

  it("moves only the selected occurrence", () => {
    const next = moveOccurrence(
      tags("2026-11-29T11:55"),
      "2026-11-29T11:55",
      "2026-11-29T12:20",
    );
    expect(next).toContain(
      `move/${encodeOccurrence("2026-11-29T11:55")}:${encodeOccurrence("2026-11-29T12:20")}`,
    );

    const properties = readNoteProperties(next);
    expect(currentOccurrence(properties, now, 30)).toBeNull();
    expect(nextOccurrence(properties, new Date(2026, 10, 29, 12, 15))?.value).toBe(
      "2026-11-29T12:20",
    );
  });

  it("advances recurring reminders past skipped occurrences", () => {
    let next = skipOccurrence(
      [...tags("2026-11-29T12:10"), "recur/daily"],
      "2026-11-29T12:10",
    );
    next = skipOccurrence(next, "2026-11-30T12:10");
    expect(
      nextOccurrence(readNoteProperties(next), new Date(2026, 10, 29, 12, 0))
        ?.value,
    ).toBe("2026-12-01T12:10");
  });
});

describe("snooze history", () => {
  it("records each snooze on the note", () => {
    const next = snoozeWithHistory(tags("2026-11-29T11:00"), "15m", now);
    const properties = readNoteProperties(next);

    expect(properties.snooze).toBe("15m");
    expect(properties.snoozeHistory).toEqual([
      { duration: "15m", at: "2026-11-29T12:00" },
    ]);

    const again = snoozeWithHistory(next, "1h", now);
    expect(readNoteProperties(again).snoozeHistory).toHaveLength(2);
  });

  it("packs multiple history entries into short reserved tags", () => {
    const base = tags("2026-11-29T11:00");
    const skipped = ["2026-11-30T11:00", "2026-12-01T11:00", "2026-12-02T11:00"];
    const next = writePropertyTags(base, {
      skipOccurrences: skipped,
      snoozeLog: [
        { duration: "5m", at: "2026-11-29T12:00" },
        { duration: "15m", at: "2026-11-29T12:05" },
        { duration: "1h", at: "2026-11-29T12:20" },
      ],
    });

    const skipTags = next.filter((tag) => tag.startsWith("skip/"));
    const snoozeTags = next.filter((tag) => tag.startsWith("snoozed/"));
    expect(skipTags.length).toBeLessThanOrEqual(2);
    expect(snoozeTags.length).toBeLessThanOrEqual(2);
    expect(next.every((tag) => tag.length <= 30)).toBe(true);

    const properties = readNoteProperties(next);
    expect(properties.skippedOccurrences).toEqual(skipped);
    expect(properties.snoozeHistory).toHaveLength(3);
  });
});
