/** Pure completion aggregation shared by server routes and unit tests. */

export type TaskStats = {
  total: number;
  currentStreak: number;
  longestStreak: number;
  completionsThisWeek: number;
  lastCompletedAt: string | null;
};

function localDay(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dayNumber(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return Math.floor(new Date(year, month - 1, date).getTime() / 86_400_000);
}

function uniqueDays(dates: Date[]) {
  return [...new Set(dates.map(localDay))].sort();
}

export function computeTaskStats(dates: Date[], now = new Date()): TaskStats {
  const days = uniqueDays(dates);
  const numbers = days.map(dayNumber);

  let longestStreak = 0;
  let currentRun = 0;
  for (let index = 0; index < numbers.length; index += 1) {
    currentRun =
      index > 0 && numbers[index] === numbers[index - 1] + 1
        ? currentRun + 1
        : 1;
    longestStreak = Math.max(longestStreak, currentRun);
  }

  const today = dayNumber(localDay(now));
  const latest = numbers.at(-1);
  let currentStreak = 0;
  if (latest === today || latest === today - 1) {
    for (let index = numbers.length - 1; index >= 0; index -= 1) {
      if (numbers[index] !== latest - currentStreak) break;
      currentStreak += 1;
    }
  }

  const weekday = (now.getDay() + 6) % 7;
  const weekStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - weekday,
  );

  return {
    total: dates.length,
    currentStreak,
    longestStreak,
    completionsThisWeek: dates.filter((date) => date >= weekStart).length,
    lastCompletedAt: dates.at(-1)?.toISOString() ?? null,
  };
}
