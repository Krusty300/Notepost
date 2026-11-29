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
      title="Notebooks couldn't load"
      description="Something went wrong while opening the notebook manager. Your notebooks are safe."
    />
  );
}
