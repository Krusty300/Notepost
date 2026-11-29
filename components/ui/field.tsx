"use client";

import * as React from "react";

import { FormStatus } from "@/components/ui/form-status";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

type FieldProps = {
  label: React.ReactNode;
  htmlFor: string;
  children: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
};

/** Label/control/description layout shared by forms across the app. */
function Field({
  label,
  htmlFor,
  children,
  description,
  error,
  className,
}: FieldProps) {
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {description ? (
        <p id={`${htmlFor}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
      ) : null}
      {error ? (
        <FormStatus id={`${htmlFor}-error`} tone="error" className="px-0 py-0">
          {error}
        </FormStatus>
      ) : null}
    </div>
  );
}

type InputFieldProps = Omit<React.ComponentProps<"input">, "type"> & {
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  wrapperClassName?: string;
};

function InputField({
  label,
  description,
  error,
  id,
  wrapperClassName,
  className,
  ref,
  ...props
}: InputFieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  const describedBy = [
    description ? `${fieldId}-description` : null,
    error ? `${fieldId}-error` : null,
    props["aria-describedby"],
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Field
      label={label}
      htmlFor={fieldId}
      description={description}
      error={error}
      className={wrapperClassName}
    >
      <Input
        ref={ref}
        {...props}
        id={fieldId}
        className={className}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : props["aria-invalid"]}
      />
    </Field>
  );
}

type TextareaFieldProps = React.ComponentProps<"textarea"> & {
  label: React.ReactNode;
  description?: React.ReactNode;
  error?: React.ReactNode;
  wrapperClassName?: string;
};

/** Uses the existing Textarea primitive; this only adds the field scaffold. */
function TextareaField({
  label,
  description,
  error,
  id,
  wrapperClassName,
  className,
  ...props
}: TextareaFieldProps) {
  const generatedId = React.useId();
  const fieldId = id ?? generatedId;
  const describedBy = [
    description ? `${fieldId}-description` : null,
    error ? `${fieldId}-error` : null,
    props["aria-describedby"],
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Field
      label={label}
      htmlFor={fieldId}
      description={description}
      error={error}
      className={wrapperClassName}
    >
      <Textarea
        {...props}
        id={fieldId}
        className={className}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : props["aria-invalid"]}
      />
    </Field>
  );
}

export { Field, InputField, TextareaField };
