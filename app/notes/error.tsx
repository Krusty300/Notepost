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
      title="Your notes couldn't load"
      description="Something went wrong while opening your workspace. Your saved notes are safe."
    />
  );
}
