"use client";

import { RouteError } from "@/components/route-error";

export default function RouteSegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteError
      error={error}
      retry={retry}
      title="This note couldn't load"
      description="Something went wrong while opening the note. Try again, or return to your workspace."
    />
  );
}
