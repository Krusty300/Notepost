"use client";

import * as React from "react";

import { CalendarPopover } from "@/components/ui/calendar-popover";
import { Field } from "@/components/ui/field";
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

  return (
    <div className={cn("grid gap-3", className)}>
      <Field label={resolvedDateLabel} htmlFor={`${baseId}-date`}>
        <DateField
          {...dateProps}
          id={`${baseId}-date`}
          label={resolvedDateLabel}
          value={date}
          disabled={disabled || dateProps?.disabled}
          onChange={(nextDate) =>
            onChange(serializeDateTimeValue(nextDate, time))
          }
        />
      </Field>
      <Field label={resolvedTimeLabel} htmlFor={`${baseId}-time`}>
        <TimeField
          {...timeProps}
          id={`${baseId}-time`}
          label={resolvedTimeLabel}
          value={time}
          disabled={disabled || !date || timeProps?.disabled}
          onChange={(nextTime) =>
            date ? onChange(serializeDateTimeValue(date, nextTime)) : undefined
          }
        />
      </Field>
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
