import { NoteDetailPanel } from "@/components/note-detail-panel";

export default function PanelLoading() {
  return (
    <NoteDetailPanel label="Loading note">
      <div className="px-6 py-12" aria-label="Loading note">
        <div className="h-4 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-6 h-8 w-2/3 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-3 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-10 space-y-3">
          <div className="h-3 w-full animate-pulse rounded bg-muted" />
          <div className="h-3 w-11/12 animate-pulse rounded bg-muted" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
        </div>
      </div>
    </NoteDetailPanel>
  );
}
