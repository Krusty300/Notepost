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
      title="Tags couldn't load"
      description="Something went wrong while opening the tag manager. Your tags are safe."
    />
  );
}
