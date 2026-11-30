"use client";

import { useRef } from "react";

import { NoteDetailPanel } from "@/components/note-detail-panel";
import {
  NoteEditorSurface,
  type NoteEditorHandle,
} from "@/components/note-editor-surface";
import type { NoteKind } from "@/lib/note-properties";

type NoteEditorPanelProps = {
  noteId?: string | null;
  draftNoteId?: string | null;
  initialKind?: NoteKind;
  initialNotebookId?: string | null;
  label?: string;
};

/** Intercepted-route shell: one portal, one focus trap, one live editor. */
export function NoteEditorPanel({
  noteId,
  draftNoteId,
  initialKind,
  initialNotebookId,
  label = "Note editor",
}: NoteEditorPanelProps) {
  const editorRef = useRef<NoteEditorHandle>(null);

  return (
    <NoteDetailPanel
      label={label}
      scroll={false}
      onBeforeClose={() => editorRef.current?.flush()}
    >
      <NoteEditorSurface
        ref={editorRef}
        noteId={noteId}
        draftNoteId={draftNoteId}
        initialKind={initialKind}
        initialNotebookId={initialNotebookId}
        variant="panel"
      />
    </NoteDetailPanel>
  );
}
