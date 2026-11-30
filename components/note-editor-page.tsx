"use client";

import { useRouter } from "next/navigation";

import { NoteEditorSurface } from "@/components/note-editor-surface";
import type { NoteKind } from "@/lib/note-properties";

type NoteEditorPageProps = {
  noteId?: string | null;
  draftNoteId?: string | null;
  initialKind?: NoteKind;
  initialNotebookId?: string | null;
};

/** Full-page fallback for reloads and deep links to the live editor. */
export function NoteEditorPage({
  noteId,
  draftNoteId,
  initialKind,
  initialNotebookId,
}: NoteEditorPageProps) {
  const router = useRouter();

  return (
    <main id="main-content" className="min-h-screen bg-background px-3 py-4 sm:px-6">
      <div className="mx-auto h-[calc(100dvh-2rem)] max-w-6xl overflow-hidden rounded-2xl border border-border/80 bg-card/95 surface-shadow">
        <NoteEditorSurface
          noteId={noteId}
          draftNoteId={draftNoteId}
          initialKind={initialKind}
          initialNotebookId={initialNotebookId}
          variant="page"
          onClose={() => router.push("/notes")}
        />
      </div>
    </main>
  );
}
