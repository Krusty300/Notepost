import { NoteDetailPanel } from "@/components/note-detail-panel";

export default function PanelLoading() {
  return (
    <NoteDetailPanel label="Loading note">
      <div
        role="status"
        aria-live="polite"
        className="px-6 py-12 text-sm text-muted-foreground"
      >
        Your Notes are loading, just a moment please
      </div>
    </NoteDetailPanel>
  );
}
