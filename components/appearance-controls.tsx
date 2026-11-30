"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, ContrastIcon, PaletteIcon } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  ACCENTS,
  applyAppearance,
  readAppearance,
  type Accent,
} from "@/lib/appearance";
import { cn } from "@/lib/utils";

export function AppearanceControls({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [accent, setAccent] = useState<Accent>("teal");
  const [highContrast, setHighContrast] = useState(false);
  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={cn("relative flex items-center gap-1", className)}
    >
      <ThemeToggle />

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Appearance settings"
        aria-expanded={open}
        aria-controls="appearance-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <PaletteIcon className="size-4" />
      </Button>

      {open && (
        <div
          id="appearance-panel"
          role="group"
          aria-label="Accent and contrast settings"
          className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
        >
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Accent
          </p>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {ACCENTS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-label={`${option.label} accent`}
                aria-pressed={accent === option.value}
                onClick={() => setAccent(option.value)}
                style={{ backgroundColor: option.color }}
                className={cn(
                  "grid size-8 place-items-center rounded-full border border-border transition-transform hover:scale-105",
                  accent === option.value &&
                    "ring-2 ring-ring ring-offset-2 ring-offset-background",
                )}
              >
                {accent === option.value && (
                  <CheckIcon className="size-3.5 text-surface-accent-foreground" />
                )}
              </button>
            ))}
          </div>

          <div className="my-3 h-px bg-border" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-pressed={highContrast}
            onClick={() => setHighContrast((value) => !value)}
            className="w-full justify-start"
          >
            <ContrastIcon className="size-4" />
            High contrast
            {highContrast && <CheckIcon className="ml-auto size-3.5" />}
          </Button>
        </div>
      )}
    </div>
  );
}
