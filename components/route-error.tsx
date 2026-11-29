"use client";

import { useEffect } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { RouteFeedback } from "@/components/route-feedback";

type RouteErrorProps = {
  error: unknown;
  retry: () => void;
  title: string;
  description: string;
};

/** Shared client boundary content for route-level error.tsx files. */
export function RouteError({
  error,
  retry,
  title,
  description,
}: RouteErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const detail =
    process.env.NODE_ENV === "development" && error instanceof Error
      ? error.message
      : null;

  return (
    <RouteFeedback title={title} description={detail || description}>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={retry}>
          Try again
        </Button>
        <Button asChild variant="ghost">
          <Link href="/notes">Back to notes</Link>
        </Button>
      </div>
    </RouteFeedback>
  );
}
