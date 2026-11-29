"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { Select } from "@/components/ui/select";
import { announcePickerOpen, onOtherPickerOpen } from "@/lib/overlay-guards";
import { useAnchoredPosition, type AnchorAlign } from "@/lib/use-anchored-position";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { cn } from "@/lib/utils";

export type CalendarMode = "date" | "time";

type CalendarPopoverProps = {
  mode: CalendarMode;
  label: string;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  align?: AnchorAlign;
  className?: string;
  "aria-label"?: string;
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const HOURS = Array.from({ length: 24 }, (_, index) =>
  String(index).padStart(2, "0"),
);
const MINUTES = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, "0"),
);
const QUICK_TIMES = ["08:00", "12:00", "17:00", "21:00"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function toISODate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseISODate(value: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function parseTimeParts(value: string | null | undefined) {
  const match = /^(\d{2}):(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour: pad(hour), minute: pad(minute) };
}

export function formatDateValue(value: string) {
  const date = parseISODate(value);
  if (!date) return "";
  return `${MONTHS[date.getMonth()].slice(0, 3)} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatTimeValue(value: string) {
  const parts = parseTimeParts(value);
  if (!parts) return "";
  const hour = Number(parts.hour);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${parts.minute} ${suffix}`;
}

function buildMonthCells(viewDate: Date) {
  const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  return Array.from({ length: 42 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  );
}

/**
 * Reusable portal picker for date and time fields. It uses native controls for
 * data entry but owns its own calendar/clock surface, so behavior is consistent
 * across forms, filters, dialogs, and inline task rows.
 */
function CalendarPopover({
  mode,
  label,
  value,
  onChange,
  id,
  placeholder,
  disabled = false,
  align = "start",
  className,
  "aria-label": ariaLabel,
}: CalendarPopoverProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const panelId = `${baseId}-calendar`;
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pickerTokenRef = useRef<object>({});
  const pendingFocusRef = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const now = new Date();
  const selectedDate = mode === "date" ? parseISODate(value) : null;
  const selectedTime = mode === "time" ? parseTimeParts(value) : null;
  const [viewDate, setViewDate] = useState(
    () =>
      selectedDate ??
      new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const [hour, setHour] = useState(selectedTime?.hour ?? "09");
  const [minute, setMinute] = useState(selectedTime?.minute ?? "00");

  const { style } = useAnchoredPosition({
    anchorRef,
    panelRef,
    active: open,
    width: 320,
    maxHeight: 440,
    align,
    offset: 6,
  });

  const closePanel = useCallback((returnFocus = true) => {
    // Restore focus before unmounting so a following key press still lands in
    // the parent form instead of falling through to an outer focus trap.
    if (returnFocus) anchorRef.current?.focus({ preventScroll: true });
    setOpen(false);
  }, []);

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: false,
    onEscape: () => closePanel(),
  });

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        panelRef.current?.contains(target) ||
        anchorRef.current?.contains(target)
      ) {
        return;
      }
      closePanel(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closePanel, open]);

  useEffect(() => {
    if (!open) return;
    return onOtherPickerOpen(pickerTokenRef.current, () => closePanel(false));
  }, [closePanel, open]);

  useLayoutEffect(() => {
    if (!open) return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      // The picker owns Escape from the moment it opens, even before focus
      // reaches its panel. Parent traps must not act on the same key press.
      event.stopImmediatePropagation();
      closePanel();
    };
    document.addEventListener("keydown", handleGlobalKeyDown, true);
    return () => document.removeEventListener("keydown", handleGlobalKeyDown, true);
  }, [closePanel, open]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const target =
        mode === "date"
          ? (panel.querySelector<HTMLButtonElement>(
              '[data-calendar-day][data-selected="true"]',
            ) ??
            panel.querySelector<HTMLButtonElement>(
              '[data-calendar-day][data-today="true"]',
            ) ??
            panel.querySelector<HTMLButtonElement>("[data-calendar-day]"))
          : panel.querySelector<HTMLSelectElement>("[data-calendar-hour]");
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, open]);

  useEffect(() => {
    if (!open || !pendingFocusRef.current) return;
    const target = panelRef.current?.querySelector<HTMLButtonElement>(
      `[data-calendar-day][data-date="${pendingFocusRef.current}"]`,
    );
    if (target) {
      target.focus({ preventScroll: true });
      pendingFocusRef.current = null;
    }
  }, [open, viewDate]);

  const monthCells = useMemo(() => buildMonthCells(viewDate), [viewDate]);
  const todayKey = toISODate(now);
  const displayValue =
    mode === "date" ? formatDateValue(value) : formatTimeValue(value);

  function openPanel() {
    if (disabled) return;
    announcePickerOpen(pickerTokenRef.current);
    const today = new Date();
    const parsedDate = mode === "date" ? parseISODate(value) : null;
    const parsedTime = mode === "time" ? parseTimeParts(value) : null;
    setViewDate(
      parsedDate ?? new Date(today.getFullYear(), today.getMonth(), 1),
    );
    setHour(parsedTime?.hour ?? "09");
    setMinute(parsedTime?.minute ?? "00");
    setOpen(true);
  }

  function focusDate(date: Date) {
    const key = toISODate(date);
    const currentMonth = `${viewDate.getFullYear()}-${viewDate.getMonth()}`;
    const nextMonth = `${date.getFullYear()}-${date.getMonth()}`;
    if (currentMonth !== nextMonth) {
      pendingFocusRef.current = key;
      setViewDate(new Date(date.getFullYear(), date.getMonth(), 1));
      return;
    }
    panelRef.current
      ?.querySelector<HTMLButtonElement>(`[data-calendar-day][data-date="${key}"]`)
      ?.focus({ preventScroll: true });
  }

  function handleDayKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, date: Date) {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in moves) {
      event.preventDefault();
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      next.setDate(next.getDate() + moves[event.key]);
      focusDate(next);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      next.setDate(next.getDate() - next.getDay());
      focusDate(next);
    } else if (event.key === "End") {
      event.preventDefault();
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      next.setDate(next.getDate() + (6 - next.getDay()));
      focusDate(next);
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      const delta = event.key === "PageUp" ? -1 : 1;
      const next = new Date(
        viewDate.getFullYear(),
        viewDate.getMonth() + delta,
        date.getDate(),
      );
      focusDate(next);
    }
  }

  function selectDay(date: Date) {
    onChange(toISODate(date));
    closePanel();
  }

  function stageTime(nextHour: string, nextMinute: string) {
    setHour(nextHour);
    setMinute(nextMinute);
  }

  /** Commit once so rapid hour/minute edits do not race the note save. */
  function commitTime(nextHour = hour, nextMinute = minute) {
    stageTime(nextHour, nextMinute);
    onChange(`${nextHour}:${nextMinute}`);
  }

  function commitAndClose() {
    if (mode === "time") commitTime();
    closePanel();
  }

  function useNow() {
    const current = new Date();
    onChange(
      mode === "date"
        ? toISODate(current)
        : `${pad(current.getHours())}:${pad(current.getMinutes())}`,
    );
    closePanel();
  }

  if (typeof document === "undefined") {
    return (
      <button id={baseId} type="button" disabled className={cn(triggerClasses, className)}>
        {placeholder ?? (mode === "date" ? "Select a date" : "Select a time")}
      </button>
    );
  }

  const Icon = mode === "date" ? CalendarDaysIcon : ClockIcon;
  const triggerText =
    displayValue ||
    placeholder ||
    (mode === "date" ? "Select a date" : "Select a time");
  const triggerLabel = ariaLabel ? `${ariaLabel}: ${triggerText}` : undefined;

  return (
    <>
      <button
        ref={anchorRef}
        id={baseId}
        type="button"
        disabled={disabled}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        data-calendar-trigger=""
        data-slot={mode === "date" ? "date-field" : "time-field"}
        className={cn(triggerClasses, className)}
        onClick={() => (open ? closePanel() : openPanel())}
      >
        <Icon
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-left",
            !displayValue && "text-muted-foreground",
          )}
        >
          {displayValue ||
            placeholder ||
            (mode === "date" ? "Select a date" : "Select a time")}
        </span>
        <ChevronRightIcon
          className={cn(
            "size-4 shrink-0 rotate-90 text-muted-foreground transition-transform",
            open && "-rotate-90",
          )}
          aria-hidden
        />
      </button>

      {open
        ? createPortal(
            <ScrollSlider
              as="div"
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label={`Choose ${label}`}
              aria-modal="true"
              data-calendar-panel=""
              data-calendar-mode={mode}
              data-focus-trap=""
              className="note-preview-enter fixed z-[120] max-h-full overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
              style={style}
            >
              {mode === "date" ? (
                <>
                  <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      aria-label="Previous month"
                      onClick={() =>
                        setViewDate(
                          (current) =>
                            new Date(
                              current.getFullYear(),
                              current.getMonth() - 1,
                              1,
                            ),
                        )
                      }
                    >
                      <ChevronLeftIcon aria-hidden />
                    </Button>
                    <p className="text-sm font-medium" aria-live="polite">
                      {MONTHS[viewDate.getMonth()]} {viewDate.getFullYear()}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      aria-label="Next month"
                      onClick={() =>
                        setViewDate(
                          (current) =>
                            new Date(
                              current.getFullYear(),
                              current.getMonth() + 1,
                              1,
                            ),
                        )
                      }
                    >
                      <ChevronRightIcon aria-hidden />
                    </Button>
                  </div>
                  <div className="grid grid-cols-7 px-2 pt-2 text-center text-[11px] font-medium text-muted-foreground">
                    {WEEKDAYS.map((weekday) => (
                      <span key={weekday}>{weekday}</span>
                    ))}
                  </div>
                  <div className="px-2 pb-2">
                    <table className="w-full table-fixed border-collapse text-center text-sm">
                      <tbody>
                        {Array.from({ length: 6 }, (_, weekIndex) => (
                          <tr key={weekIndex}>
                            {monthCells
                              .slice(weekIndex * 7, weekIndex * 7 + 7)
                              .map((date) => {
                                const dateKey = toISODate(date);
                                const isSelected = dateKey === value;
                                const isToday = dateKey === todayKey;
                                const isCurrentMonth =
                                  date.getMonth() === viewDate.getMonth();
                                return (
                                  <td key={dateKey} className="p-0">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      data-calendar-day=""
                                      data-date={dateKey}
                                      data-selected={isSelected ? "true" : undefined}
                                      data-today={isToday ? "true" : undefined}
                                      aria-label={new Intl.DateTimeFormat("en-US", {
                                        weekday: "long",
                                        month: "long",
                                        day: "numeric",
                                        year: "numeric",
                                      }).format(date)}
                                      aria-pressed={isSelected}
                                      aria-current={isToday ? "date" : undefined}
                                      tabIndex={isSelected || isToday ? 0 : -1}
                                      onKeyDown={(event) =>
                                        handleDayKeyDown(event, date)
                                      }
                                      onClick={() => selectDay(date)}
                                      className={cn(
                                        "size-10 rounded-md font-normal tabular-nums",
                                        !isCurrentMonth && "text-muted-foreground",
                                        isToday && !isSelected && "ring-1 ring-primary/60",
                                        isSelected &&
                                          "bg-primary text-primary-foreground hover:bg-primary/90",
                                      )}
                                    >
                                      {date.getDate()}
                                    </Button>
                                  </td>
                                );
                              })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="space-y-3 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Hour" htmlFor={`${baseId}-hour`}>
                      <Select
                        id={`${baseId}-hour`}
                        data-calendar-hour=""
                        value={hour}
                        className="h-11"
                        onChange={(event) => stageTime(event.target.value, minute)}
                      >
                        {HOURS.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Minute" htmlFor={`${baseId}-minute`}>
                      <Select
                        id={`${baseId}-minute`}
                        data-calendar-minute=""
                        value={minute}
                        className="h-11"
                        onChange={(event) => stageTime(hour, event.target.value)}
                      >
                        {MINUTES.map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-muted-foreground">
                      Quick times
                    </p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {QUICK_TIMES.map((quick) => (
                        <Button
                          key={quick}
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            commitTime(quick.slice(0, 2), quick.slice(3))
                          }
                        >
                          {formatTimeValue(quick)}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 border-t px-3 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onChange("");
                    closePanel();
                  }}
                >
                  Clear
                </Button>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={useNow}>
                    {mode === "date" ? "Today" : "Now"}
                  </Button>
                  <Button type="button" size="sm" onClick={commitAndClose}>
                    Done
                  </Button>
                </div>
              </div>
            </ScrollSlider>,
            document.body,
          )
        : null}
    </>
  );
}

const triggerClasses =
  "flex h-11 w-full min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]";

export { CalendarPopover };
