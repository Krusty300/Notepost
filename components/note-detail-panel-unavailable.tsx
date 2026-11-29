"use client";

import Link from "next/link";

import { useNoteDetailPanelClose } from "@/components/note-detail-panel";
import { Button } from "@/components/ui/button";

/** Panel-safe replacement for the full page's notFound() state. */
export function NoteDetailPanelUnavailable() {
  const close = useNoteDetailPanelClose();

  return (
    <div className="px-6 py-16 text-center sm:py-24">
      <p className="text-lg font-semibold">This note is no longer available.</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        It may have been moved to trash, or it belongs to a different account.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => close?.()}>
          Close panel
        </Button>
        <Button asChild variant="ghost">
          <Link href="/notes">Open notes list</Link>
        </Button>
      </div>
    </div>
  );
}
