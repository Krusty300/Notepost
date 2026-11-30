import { redirect } from "next/navigation";

import { NoteDetailPanel } from "@/components/note-detail-panel";
import { NoteDetailPanelUnavailable } from "@/components/note-detail-panel-unavailable";
import { NoteEditorPanel } from "@/components/note-editor-panel";
import { loadNoteDetail } from "@/lib/note-detail-data";
import { getCurrentUser } from "@/lib/session";

type InterceptedEditNotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function InterceptedEditNotePage({
  params,
}: InterceptedEditNotePageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const detail = await loadNoteDetail(id, user.id);

  if (!detail) {
    return (
      <NoteDetailPanel label="Note unavailable">
        <NoteDetailPanelUnavailable />
      </NoteDetailPanel>
    );
  }

  return <NoteEditorPanel noteId={id} />;
}
