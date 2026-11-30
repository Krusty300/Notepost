/** Compact, reversible encodings for reminder occurrences stored in tags. */

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function temporalParts(value: string) {
  const normalized = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(normalized);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  if (match[4] === undefined || match[5] === undefined) {
    return { date: new Date(year, month - 1, day, 12, 0, 0, 0), allDay: true };
  }

  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (hours > 23 || minutes > 59) return null;

  return {
    date: new Date(year, month - 1, day, hours, minutes, 0, 0),
    allDay: false,
  };
}

function localDateString(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDateTimeValue(date: Date) {
  return `${localDateString(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Encodes a local `YYYY-MM-DD[T HH:mm]` occurrence into a short tag-safe code. */
export function encodeOccurrence(value: string) {
  const parsed = temporalParts(value);
  if (!parsed) return null;

  if (parsed.allDay) {
    return `d${localDateString(parsed.date).replace(/-/g, "")}`;
  }

  return `t${Math.floor(parsed.date.getTime() / 60_000).toString(36)}`;
}

/** Decodes an occurrence code back to its normalized local value. */
export function decodeOccurrence(code: string) {
  if (!/^[dt][0-9a-z]+$/i.test(code)) return null;

  if (code[0].toLowerCase() === "d") {
    const digits = code.slice(1);
    if (!/^\d{8}$/.test(digits)) return null;
    const year = Number(digits.slice(0, 4));
    const month = Number(digits.slice(4, 6));
    const day = Number(digits.slice(6, 8));
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return localDateString(date);
  }

  const minutes = Number.parseInt(code.slice(1), 36);
  if (!Number.isFinite(minutes)) return null;
  return localDateTimeValue(new Date(minutes * 60_000));
}

/** True when a value round-trips through the compact encoding. */
export function isValidOccurrence(value: string) {
  const code = encodeOccurrence(value);
  return code !== null && decodeOccurrence(code) === value;
}
