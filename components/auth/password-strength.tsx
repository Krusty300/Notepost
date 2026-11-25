"use client";

import { CheckIcon, CircleIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const REQUIREMENTS = [
  {
    id: "length",
    label: "8+ characters",
    test: (value: string) => value.length >= 8,
  },
  {
    id: "case",
    label: "Upper & lowercase",
    test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value),
  },
  {
    id: "number",
    label: "A number",
    test: (value: string) => /\d/.test(value),
  },
  {
    id: "symbol",
    label: "A symbol",
    test: (value: string) => /[^A-Za-z0-9]/.test(value),
  },
] as const;

const LABELS = ["Very weak", "Weak", "Fair", "Good", "Strong"] as const;

const BAR_COLORS = [
  "bg-destructive",
  "bg-amber-500",
  "bg-teal-500",
  "bg-emerald-500",
] as const;

export function PasswordStrength({
  password,
  id,
}: {
  password: string;
  id?: string;
}) {
  const passed = REQUIREMENTS.filter((requirement) => requirement.test(password)).length;
  const label = password.length === 0 ? "Add a password" : LABELS[passed];
  const barColor = passed > 0 ? BAR_COLORS[passed - 1] : "bg-muted";

  return (
    <div id={id} className="mt-2">
      <div className="flex items-center justify-between gap-2">
        <p aria-live="polite" className="text-xs font-medium text-muted-foreground">
          Password strength: {label}
        </p>
        <span className="text-xs text-muted-foreground">{passed}/4</span>
      </div>

      <div
        role="meter"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={passed}
        aria-valuetext={label}
        className="mt-2 flex gap-1.5"
      >
        {REQUIREMENTS.map((requirement, index) => (
          <span
            key={requirement.id}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              index < passed ? barColor : "bg-muted",
            )}
          />
        ))}
      </div>

      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {REQUIREMENTS.map((requirement) => {
          const met = requirement.test(password);

          return (
            <li
              key={requirement.id}
              className={cn(
                "flex items-center gap-1.5 text-xs",
                met ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
              )}
            >
              {met ? (
                <CheckIcon className="size-3.5 shrink-0" />
              ) : (
                <CircleIcon className="size-3.5 shrink-0" />
              )}
              {requirement.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
