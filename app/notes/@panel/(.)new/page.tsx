import { redirect } from "next/navigation";

import { NoteEditorPanel } from "@/components/note-editor-panel";
import { NOTE_KINDS, type NoteKind } from "@/lib/note-kinds";
import { getNotebooks } from "@/lib/notebook-query";
import { UNORGANIZED_NOTEBOOK } from "@/lib/notes-shared";
import { getCurrentUser } from "@/lib/session";

type InterceptedNewNotePageProps = {
  searchParams: Promise<{ kind?: string; notebook?: string; draft?: string }>;
};

export default async function InterceptedNewNotePage({
  searchParams,
}: InterceptedNewNotePageProps) {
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
    <NoteEditorPanel
      draftNoteId={draft || null}
      initialKind={initialKind}
      initialNotebookId={initialNotebookId}
    />
  );
}
