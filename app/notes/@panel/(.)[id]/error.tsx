"use client";

import { useRouter } from "next/navigation";

import { NoteDetailPanel } from "@/components/note-detail-panel";
import { Button } from "@/components/ui/button";

export default function PanelError({
  reset,
}: {
  error: unknown;
  reset: () => void;
}) {
  const router = useRouter();

  return (
    <NoteDetailPanel label="Note unavailable">
      <div className="px-6 py-16 text-center">
        <p className="text-lg font-semibold">This note couldn&apos;t load.</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          Try again, or close the panel and return to your workspace.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={reset}>
            Try again
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
          >
            Close panel
          </Button>
        </div>
      </div>
    </NoteDetailPanel>
  );
}
