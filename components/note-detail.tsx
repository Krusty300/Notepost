import { NoteDetailView, type NoteDetailViewProps } from "@/components/note-detail-view";

/**
 * Full-page shell. The intercepted panel renders the same view with
 * `variant="panel"` so note actions and content never drift apart.
 */
export function NoteDetail(props: NoteDetailViewProps) {
  return <NoteDetailView {...props} variant="page" />;
}
