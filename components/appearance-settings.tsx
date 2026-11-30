"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  CheckIcon,
  ContrastIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
} from "lucide-react";

import {
  ACCENTS,
  applyAppearance,
  readAppearance,
  type Accent,
} from "@/lib/appearance";
import { cn } from "@/lib/utils";

const THEMES = [
  { value: "system", label: "System", icon: MonitorIcon },
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
] as const;

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const [accent, setAccent] = useState<Accent>("teal");
  const [highContrast, setHighContrast] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      const current = readAppearance();
      setAccent(current.accent);
      setHighContrast(current.highContrast);
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (!ready) return;
    applyAppearance(accent, highContrast);
  }, [ready, accent, highContrast]);

  const activeTheme = theme ?? "system";

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-sm font-medium">Theme</legend>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose light, dark, or follow your device setting.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {THEMES.map((option) => {
            const Icon = option.icon;
            const active = activeTheme === option.value;

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(option.value)}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors",
                  active
                    ? "border-surface-accent bg-surface-accent/10 font-medium"
                    : "hover:bg-accent",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {option.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Accent color</legend>
        <p className="mt-1 text-xs text-muted-foreground">
          Changes buttons, links, highlights, and focus rings.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {ACCENTS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-label={`${option.label} accent`}
              aria-pressed={accent === option.value}
              onClick={() => setAccent(option.value)}
              style={{ backgroundColor: option.color }}
              className={cn(
                "grid size-11 place-items-center rounded-full border border-border transition-transform hover:scale-105",
                accent === option.value &&
                  "ring-2 ring-ring ring-offset-2 ring-offset-background",
              )}
            >
              {accent === option.value && (
                <CheckIcon className="size-4 text-surface-accent-foreground" aria-hidden />
              )}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-medium">Contrast</legend>
        <button
          type="button"
          aria-pressed={highContrast}
          onClick={() => setHighContrast((value) => !value)}
          className={cn(
            "mt-3 flex min-h-11 w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-accent",
            highContrast && "border-surface-accent bg-surface-accent/10",
          )}
        >
          <ContrastIcon className="size-4" aria-hidden />
          <span className="flex-1">
            High contrast
            <span className="block text-xs text-muted-foreground">
              Strengthen text and borders for easier reading.
            </span>
          </span>
          {highContrast && <CheckIcon className="size-4" aria-hidden />}
        </button>
      </fieldset>
    </div>
  );
}
