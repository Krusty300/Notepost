/** Small, dependency-free parser for human date phrases used by task fields. */

export type ParsedTemporal = {
  /** Accepted by `normalizeTemporalValue`: `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm`. */
  value: string;
  allDay: boolean;
  /** Human explanation shown next to the parsed field. */
  label: string;
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const NAMED_TIMES: Record<string, [number, number]> = {
  midnight: [0, 0],
  morning: [9, 0],
  noon: [12, 0],
  afternoon: [14, 0],
  evening: [19, 0],
  tonight: [20, 0],
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isValidDate(date: Date) {
  return (
    Number.isFinite(date.getTime()) &&
    date.getFullYear() >= 1000 &&
    date.getFullYear() <= 9999
  );
}

function withTime(date: Date, hour: number, minute: number) {
  const next = startOfDay(date);
  next.setHours(hour, minute, 0, 0);
  return next;
}

function parseExact(value: string): ParsedTemporal | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/i.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    !isValidDate(date) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  if (match[4] === undefined) {
    return { value: formatDate(date), allDay: true, label: "Exact date" };
  }

  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour > 23 || minute > 59) return null;

  return {
    value: `${formatDate(date)}T${pad(hour)}:${pad(minute)}`,
    allDay: false,
    label: "Exact date and time",
  };
}

function parseClock(text: string): [number, number] | null {
  const named = Object.keys(NAMED_TIMES).find((name) =>
    new RegExp(`\\b${name}\\b`).test(text),
  );
  if (named) return NAMED_TIMES[named];

  const match = /\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i.exec(text);
  if (!match) return null;

  let hour = Number(match[1]);
  const minute = match[2] === undefined ? 0 : Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (minute > 59) return null;

  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour %= 12;
    if (meridiem === "pm") hour += 12;
  } else if (hour > 23) {
    return null;
  }

  return [hour, minute];
}

function resolveDay(text: string, now: Date) {
  const today = startOfDay(now);
  const weekdayPattern = Object.keys(WEEKDAYS).join("|");

  const nextWeek = new RegExp(`^next\\s+week\\b`).exec(text);
  if (nextWeek) {
    const mondayOffset = (today.getDay() + 6) % 7;
    const date = addDays(today, 7 - mondayOffset);
    return { date, label: "Next week" };
  }

  const nextWeekday = new RegExp(`^next\\s+(${weekdayPattern})\\b`, "i").exec(
    text,
  );
  if (nextWeekday) {
    const target = WEEKDAYS[nextWeekday[1].toLowerCase()];
    const mondayOffset = (today.getDay() + 6) % 7;
    const nextMonday = addDays(today, 7 - mondayOffset);
    const date = addDays(nextMonday, (target + 6) % 7);
    return { date, label: `Next ${nextWeekday[1]}` };
  }

  const simple = /^(the day after tomorrow|tomorrow|today|tonight|yesterday)\b/i.exec(
    text,
  );
  if (simple) {
    const word = simple[1].toLowerCase();
    const offsets: Record<string, number> = {
      yesterday: -1,
      today: 0,
      tonight: 0,
      tomorrow: 1,
      "the day after tomorrow": 2,
    };
    return {
      date: addDays(today, offsets[word]),
      label: word === "the day after tomorrow" ? "Day after tomorrow" : word,
      defaultTime: word === "tonight" ? ([20, 0] as [number, number]) : undefined,
    };
  }

  const weekday = new RegExp(`^(${weekdayPattern})\\b`, "i").exec(text);
  if (weekday) {
    const target = WEEKDAYS[weekday[1].toLowerCase()];
    const days = (target - today.getDay() + 7) % 7;
    return { date: addDays(today, days), label: weekday[1] };
  }

  return null;
}

/**
 * Parses phrases such as `tomorrow 3pm`, `next Friday`, and `in 20 minutes`
 * into values the note property parser already accepts.
 */
export function parseNaturalTemporal(
  input: string,
  now: Date = new Date(),
): ParsedTemporal | null {
  const original = input.trim();
  if (!original) return null;

  const exact = parseExact(original);
  if (exact) return exact;
  if (/^\d{4}-\d{2}-\d{2}/.test(original)) return null;

  let text = original.toLowerCase().replace(/\s+/g, " ");
  text = text.replace(/^(on|at|by|for)\s+/, "");

  const duration = /^in\s+(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|wks?|w)\b/.exec(
    text,
  );
  if (duration) {
    const amount = Number(duration[1]);
    const unit = duration[2].toLowerCase();
    const minutes =
      unit.startsWith("m")
        ? amount
        : unit.startsWith("h")
          ? amount * 60
          : unit.startsWith("d")
            ? amount * 1440
            : amount * 10080;
    if (!Number.isFinite(minutes)) return null;

    const target = new Date(now.getTime() + minutes * 60_000);
    return {
      value: `${formatDate(target)}T${pad(target.getHours())}:${pad(target.getMinutes())}`,
      allDay: false,
      label: `In ${amount} ${unit.replace(/s$/, "")}`,
    };
  }

  const day = resolveDay(text, now);
  if (day) {
    const consumed = day.label.split(" ").pop() ?? day.label;
    const afterDay = text.replace(
      new RegExp(
        `^(?:the day after tomorrow|tomorrow|today|tonight|yesterday|next\\s+week|next\\s+${consumed}|${consumed})\\b`,
      ),
      "",
    );
    const parsedClock = parseClock(afterDay);
    if (!parsedClock && /\d/.test(afterDay)) return null;
    const time = parsedClock ?? day.defaultTime ?? null;

    const date = day.date;
    if (!isValidDate(date)) return null;

    if (!time) {
      return { value: formatDate(date), allDay: true, label: day.label };
    }

    const target = withTime(date, time[0], time[1]);
    return {
      value: `${formatDate(target)}T${pad(time[0])}:${pad(time[1])}`,
      allDay: false,
      label: `${day.label} at ${pad(time[0])}:${pad(time[1])}`,
    };
  }

  const time = parseClock(text);
  if (time) {
    const target = withTime(now, time[0], time[1]);
    return {
      value: `${formatDate(target)}T${pad(time[0])}:${pad(time[1])}`,
      allDay: false,
      label: `Today at ${pad(time[0])}:${pad(time[1])}`,
    };
  }

  return null;
}

/** Convenience wrapper for due/reminder fields that only need the stored value. */
export function parseNaturalDateValue(input: string, now?: Date) {
  return parseNaturalTemporal(input, now)?.value ?? null;
}
