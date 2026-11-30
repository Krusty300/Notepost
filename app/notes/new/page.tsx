import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { NoteEditorPage } from "@/components/note-editor-page";
import { NOTE_KINDS, type NoteKind } from "@/lib/note-kinds";
import { getNotebooks } from "@/lib/notebook-query";
import { UNORGANIZED_NOTEBOOK } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "New note",
  robots: {
    index: false,
    follow: false,
  },
};

type NewNotePageProps = {
  searchParams: Promise<{ kind?: string; notebook?: string; draft?: string }>;
};

export default async function NewNotePage({ searchParams }: NewNotePageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { kind, notebook, draft } = await searchParams;
  const initialKind =
    kind && (NOTE_KINDS as readonly string[]).includes(kind)
      ? (kind as NoteKind)
      : undefined;
  const notebooks = await getNotebooks(user.id);
  const initialNotebookId =
    notebook &&
    (notebook === UNORGANIZED_NOTEBOOK ||
      notebooks.some((item) => item.id === notebook))
      ? notebook
      : null;

  return (
    <NoteEditorPage
      draftNoteId={draft || null}
      initialKind={initialKind}
      initialNotebookId={initialNotebookId}
    />
  );
}
