"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

function Checkbox({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      className={cn(
        "accent-[var(--surface-accent)] size-4 shrink-0 cursor-pointer rounded-sm border-input shadow-xs outline-none disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        className,
      )}
      {...props}
    />
  );
}

type CheckboxRowProps = Omit<React.ComponentProps<"input">, "type"> & {
  label: React.ReactNode;
  description?: React.ReactNode;
  wrapperClassName?: string;
  inputClassName?: string;
};

function CheckboxRow({
  label,
  description,
  id,
  wrapperClassName,
  inputClassName,
  className,
  ...props
}: CheckboxRowProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-description` : undefined;

  return (
    <label
      htmlFor={inputId}
      className={cn("flex min-h-11 items-start gap-3 text-sm", wrapperClassName)}
    >
      <Checkbox
        {...props}
        id={inputId}
        aria-describedby={descriptionId ?? props["aria-describedby"]}
        className={cn("mt-0.5 size-5", className, inputClassName)}
      />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {description ? (
          <span id={descriptionId} className="block text-xs text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export { Checkbox, CheckboxRow };
