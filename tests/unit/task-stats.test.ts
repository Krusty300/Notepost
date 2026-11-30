import { describe, expect, it } from "vitest";

import { computeTaskStats } from "@/lib/task-stats-core";

function at(day: number, hour = 9) {
  return new Date(2026, 10, day, hour, 0, 0);
}

describe("computeTaskStats", () => {
  const now = at(29, 12);

  it("counts a streak ending today", () => {
    const stats = computeTaskStats([at(27), at(28), at(29)], now);
    expect(stats.currentStreak).toBe(3);
    expect(stats.longestStreak).toBe(3);
    expect(stats.completionsThisWeek).toBe(3);
    expect(stats.total).toBe(3);
  });

  it("keeps a streak that ended yesterday", () => {
    const stats = computeTaskStats([at(27), at(28)], now);
    expect(stats.currentStreak).toBe(2);
    expect(stats.longestStreak).toBe(2);
  });

  it("resets streaks after a gap", () => {
    const stats = computeTaskStats([at(20), at(21), at(29)], now);
    expect(stats.currentStreak).toBe(1);
    expect(stats.longestStreak).toBe(2);
  });

  it("returns zero stats without completions", () => {
    expect(computeTaskStats([], now)).toMatchObject({
      total: 0,
      currentStreak: 0,
      longestStreak: 0,
      completionsThisWeek: 0,
      lastCompletedAt: null,
    });
  });
});
