import type { ReactNode } from "react";

import { LoadingNoteCharacter } from "@/components/loading-note-character";
import { cn } from "@/lib/utils";

type RouteFeedbackProps = {
  title: string;
  description: string;
  children?: ReactNode;
  /** Keep the heading and copy available to screen readers only. */
  hideCopy?: boolean;
};

/** Shared frame for route-level loading and error states. */
export function RouteFeedback({
  title,
  description,
  children,
  hideCopy = false,
}: RouteFeedbackProps) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="notes-paper min-h-dvh focus:outline-none"
    >
      <div className="mx-auto w-full max-w-2xl px-6 py-16 sm:py-24">
        <section
          className={cn(
            "surface-shadow rounded-2xl border border-border bg-card/90 p-6 text-card-foreground",
            "sm:p-8",
          )}
        >
          <h1
            className={cn(
              "font-sans text-2xl font-bold tracking-tight",
              hideCopy && "sr-only",
            )}
          >
            {title}
          </h1>
          <p
            className={cn(
              "mt-2 text-sm leading-relaxed text-muted-foreground",
              hideCopy && "sr-only",
            )}
          >
            {description}
          </p>
          {children && <div className="mt-6">{children}</div>}
        </section>
      </div>
    </main>
  );
}

type RouteLoadingProps = {
  label: string;
  scene?: "general" | "notes";
};

/** Lightweight skeleton shown while a route segment streams in. */
export function RouteLoading({ label, scene = "general" }: RouteLoadingProps) {
  if (scene === "notes") {
    return (
      <RouteFeedback
        title="Your notes"
        description="Loading your notes..."
        hideCopy
      >
        <div
          role="status"
          aria-live="polite"
          data-loading-scene="notes"
          className="flex justify-center"
        >
          <span className="sr-only">Loading your notes...</span>
          <LoadingNoteCharacter />
        </div>
      </RouteFeedback>
    );
  }

  return (
    <RouteFeedback title={label} description="Getting everything ready.">
      <div role="status" aria-live="polite" className="flex items-center gap-3">
        <span
          aria-hidden
          className="size-2 animate-pulse rounded-full bg-surface-accent"
        />
        <span className="text-sm text-muted-foreground">
          Loading {label.toLowerCase()}...
        </span>
      </div>
    </RouteFeedback>
  );
}
