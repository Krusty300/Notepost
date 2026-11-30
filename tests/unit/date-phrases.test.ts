import { describe, expect, it } from "vitest";

import { parseNaturalTemporal } from "@/lib/date-phrases";

const now = new Date(2026, 10, 29, 12, 0, 0);

describe("parseNaturalTemporal", () => {
  it("parses tomorrow with a time", () => {
    expect(parseNaturalTemporal("tomorrow 3pm", now)).toMatchObject({
      value: "2026-11-30T15:00",
      allDay: false,
    });
    expect(parseNaturalTemporal("tomorrow at 9:30am", now)?.value).toBe(
      "2026-11-30T09:30",
    );
  });

  it("parses next Friday as the Friday of next week", () => {
    expect(parseNaturalTemporal("next Friday", now)).toMatchObject({
      value: "2026-12-04",
      allDay: true,
    });
    expect(parseNaturalTemporal("next friday at 9:30am", now)?.value).toBe(
      "2026-12-04T09:30",
    );
  });

  it("parses relative durations from now", () => {
    expect(parseNaturalTemporal("in 20 minutes", now)?.value).toBe(
      "2026-11-29T12:20",
    );
    expect(parseNaturalTemporal("in 2 hours", now)?.value).toBe(
      "2026-11-29T14:00",
    );
    expect(parseNaturalTemporal("in 3 days", now)?.value).toBe(
      "2026-12-02T12:00",
    );
  });

  it("parses today, tonight, weekdays, and bare times", () => {
    expect(parseNaturalTemporal("today", now)?.value).toBe("2026-11-29");
    expect(parseNaturalTemporal("tonight", now)?.value).toBe(
      "2026-11-29T20:00",
    );
    expect(parseNaturalTemporal("Friday", now)?.value).toBe("2026-12-04");
    expect(parseNaturalTemporal("3pm", now)?.value).toBe("2026-11-29T15:00");
    expect(parseNaturalTemporal("noon", now)?.value).toBe("2026-11-29T12:00");
  });

  it("keeps already-normalized values", () => {
    expect(parseNaturalTemporal("2026-12-01", now)).toMatchObject({
      value: "2026-12-01",
      allDay: true,
    });
    expect(parseNaturalTemporal("2026-12-01T08:05", now)?.value).toBe(
      "2026-12-01T08:05",
    );
  });

  it("rejects unknown or invalid phrases", () => {
    expect(parseNaturalTemporal("maybe later", now)).toBeNull();
    expect(parseNaturalTemporal("2026-02-30", now)).toBeNull();
    expect(parseNaturalTemporal("tomorrow 27pm", now)).toBeNull();
  });
});
