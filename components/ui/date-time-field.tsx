"use client";

import * as React from "react";

import { CalendarPopover } from "@/components/ui/calendar-popover";
import { Field } from "@/components/ui/field";
import { parseNaturalTemporal } from "@/lib/date-phrases";
import type { AnchorAlign } from "@/lib/use-anchored-position";
import { cn } from "@/lib/utils";

export function parseDateTimeValue(value: string | null | undefined) {
  if (!value) return { date: "", time: "" };
  const [date, time] = value.split("T");
  return { date: date ?? "", time: time ?? "" };
}

export function serializeDateTimeValue(date: string, time: string) {
  if (!date) return null;
  return time ? `${date}T${time}` : date;
}

type PickerProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  align?: AnchorAlign;
  className?: string;
  "aria-label"?: string;
};

function DateField({
  label,
  "aria-label": ariaLabel,
  ...props
}: PickerProps) {
  return (
    <CalendarPopover
      mode="date"
      label={ariaLabel ?? label ?? "Date"}
      aria-label={ariaLabel}
      {...props}
    />
  );
}

function TimeField({
  label,
  "aria-label": ariaLabel,
  ...props
}: PickerProps) {
  return (
    <CalendarPopover
      mode="time"
      label={ariaLabel ?? label ?? "Time"}
      aria-label={ariaLabel}
      {...props}
    />
  );
}

type DateTimeFieldProps = {
  label: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  dateLabel?: string;
  timeLabel?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  dateProps?: Omit<PickerProps, "value" | "onChange" | "label">;
  timeProps?: Omit<PickerProps, "value" | "onChange" | "label">;
};

/** Paired date/time pickers stored as one ISO-like `date` or `dateTtime`. */
function DateTimeField({
  label,
  value,
  onChange,
  dateLabel,
  timeLabel,
  id,
  disabled = false,
  className,
  dateProps,
  timeProps,
}: DateTimeFieldProps) {
  const generatedId = React.useId();
  const baseId = id ?? generatedId;
  const { date, time } = parseDateTimeValue(value);
  const resolvedDateLabel = dateLabel ?? `${label} date`;
  const resolvedTimeLabel = timeLabel ?? `${label} time`;
  const [phrase, setPhrase] = React.useState("");
  const [phraseError, setPhraseError] = React.useState<string | null>(null);

  function applyPhrase() {
    const trimmed = phrase.trim();
    if (!trimmed) return;
    const parsed = parseNaturalTemporal(trimmed);
    if (!parsed) {
      setPhraseError(`Could not understand “${trimmed}”`);
      return;
    }
    setPhraseError(null);
    setPhrase(parsed.label);
    onChange(parsed.value);
  }

  return (
    <div className={cn("grid gap-3", className)}>
      <Field label={resolvedDateLabel} htmlFor={`${baseId}-date`}>
        <DateField
          {...dateProps}
          id={`${baseId}-date`}
          label={resolvedDateLabel}
          value={date}
          disabled={disabled || dateProps?.disabled}
          onChange={(nextDate) => {
            setPhrase("");
            setPhraseError(null);
            onChange(serializeDateTimeValue(nextDate, time));
          }}
        />
      </Field>
      <Field label={resolvedTimeLabel} htmlFor={`${baseId}-time`}>
        <TimeField
          {...timeProps}
          id={`${baseId}-time`}
          label={resolvedTimeLabel}
          value={time}
          disabled={disabled || !date || timeProps?.disabled}
          onChange={(nextTime) => {
            setPhrase("");
            setPhraseError(null);
            if (date) onChange(serializeDateTimeValue(date, nextTime));
          }}
        />
      </Field>
      <Field
        label={`${label} phrase`}
        htmlFor={`${baseId}-phrase`}
        description="Try “tomorrow 3pm”, “next Friday”, or “in 20 minutes”."
      >
        <input
          id={`${baseId}-phrase`}
          data-date-phrase=""
          className="h-11 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-surface-accent focus-visible:ring-2 focus-visible:ring-surface-accent/30 disabled:cursor-not-allowed disabled:opacity-60"
          value={phrase}
          disabled={disabled}
          placeholder="Type a date phrase"
          aria-invalid={phraseError ? true : undefined}
          aria-describedby={
            [
              phraseError ? `${baseId}-phrase-error` : null,
              `${baseId}-phrase-description`,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={(event) => {
            setPhrase(event.target.value);
            setPhraseError(null);
          }}
          onBlur={applyPhrase}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              applyPhrase();
              event.currentTarget.blur();
            }
          }}
        />
      </Field>
      {phraseError && (
        <p id={`${baseId}-phrase-error`} role="alert" className="text-xs text-destructive">
          {phraseError}
        </p>
      )}
    </div>
  );
}

export type DateRange = { from: string; to: string };

type DateRangeFieldProps = {
  label: string;
  value: DateRange;
  onChange: (value: DateRange) => void;
  fromLabel?: string;
  toLabel?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
};

/** Shared two-field date range used by filters and reports. */
function DateRangeField({
  label,
  value,
  onChange,
  fromLabel = "From",
  toLabel = "To",
  id,
  disabled = false,
  className,
}: DateRangeFieldProps) {
  const generatedId = React.useId();
  const baseId = id ?? generatedId;

  return (
    <div className={cn("space-y-1", className)}>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label={fromLabel} htmlFor={`${baseId}-from`}>
          <DateField
            id={`${baseId}-from`}
            label={`${label} ${fromLabel}`}
            value={value.from}
            disabled={disabled}
            onChange={(from) => onChange({ from, to: value.to })}
            className="px-2 text-xs"
          />
        </Field>
        <Field label={toLabel} htmlFor={`${baseId}-to`}>
          <DateField
            id={`${baseId}-to`}
            label={`${label} ${toLabel}`}
            value={value.to}
            disabled={disabled}
            onChange={(to) => onChange({ from: value.from, to })}
            className="px-2 text-xs"
          />
        </Field>
      </div>
    </div>
  );
}

export { DateField, DateTimeField, DateRangeField, TimeField };
