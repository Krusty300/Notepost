import {
  NOTE_KIND_PROPERTY_KEYS,
  effectiveRemindAt,
  type NoteProperties,
} from "@/lib/note-properties";

export type CalendarEventInput = {
  uid: string;
  title: string;
  description?: string;
  startValue: string;
  allDay?: boolean;
};

function icsEscape(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function stamp(date: Date) {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function dayStamp(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function parseStart(value: string, allDay: boolean) {
  const normalized = value.trim();
  const [day, time] = normalized.split("T");
  const parts = day.split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }

  const [year, month, date] = parts;
  if (allDay || !time) {
    const start = new Date(year, month - 1, date, 12);
    return {
      allDay: true,
      start,
      end: new Date(year, month - 1, date + 1, 12),
    };
  }

  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  const start = new Date(year, month - 1, date, hours, minutes, 0, 0);
  return {
    allDay: false,
    start,
    end: new Date(start.getTime() + 30 * 60 * 1000),
  };
}

/** Builds a single-event ICS calendar file from note metadata. */
export function buildCalendarEvent(
  input: CalendarEventInput,
  now = new Date(),
) {
  const parsed = parseStart(input.startValue, Boolean(input.allDay));
  if (!parsed) return null;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Notes App//Note Details//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${icsEscape(input.uid)}@notes-app`,
    `DTSTAMP:${stamp(now)}`,
    parsed.allDay
      ? `DTSTART;VALUE=DATE:${dayStamp(parsed.start)}`
      : `DTSTART:${stamp(parsed.start)}`,
    parsed.allDay
      ? `DTEND;VALUE=DATE:${dayStamp(parsed.end)}`
      : `DTEND:${stamp(parsed.end)}`,
    `SUMMARY:${icsEscape(input.title || "Untitled note")}`,
  ];

  if (input.description?.trim()) {
    lines.push(`DESCRIPTION:${icsEscape(input.description.slice(0, 500))}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

/** Picks the stored due or reminder value that belongs to the note's kind. */
export function noteCalendarEvent(
  note: { id: string; title: string; content: string },
  properties: NoteProperties,
  now = new Date(),
) {
  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[properties.kind]);
  let startValue: string | null = null;
  let allDay = false;

  if (allowed.has("due") && properties.due) {
    startValue = properties.due.value;
    allDay = properties.due.allDay || !startValue.includes("T");
  } else if (allowed.has("remind") && properties.remindAt) {
    const value =
      properties.kind === "reminder"
        ? (effectiveRemindAt(properties) ?? properties.remindAt)
        : properties.remindAt;
    startValue = value;
    allDay = !value.includes("T");
  }

  if (!startValue) return null;

  return buildCalendarEvent(
    {
      uid: note.id,
      title: note.title || "Untitled note",
      description: note.content.replace(/^#+\s*/gm, "").slice(0, 500),
      startValue,
      allDay,
    },
    now,
  );
}
