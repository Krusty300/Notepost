import { redirect } from "next/navigation";

import { NoteDetailPanel } from "@/components/note-detail-panel";
import { NoteDetailPanelUnavailable } from "@/components/note-detail-panel-unavailable";
import { NoteDetailView } from "@/components/note-detail-view";
import { loadNoteDetail } from "@/lib/note-detail-data";
import { getCurrentUser } from "@/lib/session";

type InterceptedNotePageProps = {
  params: Promise<{ id: string }>;
};

export default async function InterceptedNotePage({
  params,
}: InterceptedNotePageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const detail = await loadNoteDetail(id, user.id);

  return (
    <NoteDetailPanel label={detail ? `Note: ${detail.note.title || "Untitled note"}` : "Note unavailable"}>
      {detail ? (
        <NoteDetailView
          key={detail.note.id}
          userId={user.id}
          note={detail.note}
          notebooks={detail.notebooks}
          notebookName={detail.notebookName}
          shareActive={detail.shareActive}
          shareExpiresAt={detail.shareExpiresAt}
          previous={detail.previous}
          next={detail.next}
          pagerScope={detail.pagerScope}
          related={detail.related}
          backlinks={detail.backlinks}
          wikiLinks={detail.wikiLinks}
          variant="panel"
        />
      ) : (
        <NoteDetailPanelUnavailable />
      )}
    </NoteDetailPanel>
  );
}
