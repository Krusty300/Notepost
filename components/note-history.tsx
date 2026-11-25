"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  HistoryIcon,
  LoaderCircleIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { Button } from "@/components/ui/button";
import {
  formatRelativeDate,
  type Note,
  type RevisionsResponse,
} from "@/lib/notes-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

type NoteHistoryProps = {
  noteId: string;
  noteTitle: string;
  onRestored: (note: Note) => void;
};

export function NoteHistory({ noteId, noteTitle, onRestored }: NoteHistoryProps) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<RevisionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  const close = () => setOpen(false);
  const closeAndReturnFocus = () => {
    triggerRef.current?.focus({ preventScroll: true });
    close();
  };
  const openAndLoad = () => {
    setData(null);
    setError(null);
    setLoading(true);
    setOpen(true);
  };

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();

    fetch(`/api/notes/${noteId}/revisions`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load version history.");
        return (await response.json()) as RevisionsResponse;
      })
      .then(setData)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not load version history.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [noteId, open]);

  async function restore(revisionId: string) {
    if (restoringId) return;
    setRestoringId(revisionId);
    setError(null);

    try {
      const response = await fetch(
        `/api/notes/${noteId}/revisions/${revisionId}/restore`,
        { method: "POST" },
      );

      if (!response.ok) throw new Error("Could not restore that version.");

      onRestored((await response.json()) as Note);
      closeAndReturnFocus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore that version.");
    } finally {
      setRestoringId(null);
    }
  }

  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(640, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="sm"
        onClick={() => (open ? closeAndReturnFocus() : openAndLoad())}
        aria-label={`Version history for ${noteTitle || "Untitled note"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <HistoryIcon aria-hidden />
        History
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              aria-hidden
              onClick={closeAndReturnFocus}
              className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px]"
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={headingId}
              data-note-history-dialog=""
              tabIndex={-1}
              className="surface-shadow fixed z-[90] flex -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-popover p-0 text-popover-foreground shadow-2xl"
              style={panelStyle}
            >
              <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
                <div>
                  <h2 id={headingId} className="font-sans text-base font-semibold">
                    Version history
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {data
                      ? `Showing the latest ${data.revisions.length} saved versions.`
                      : "Saved versions of this note."}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close version history"
                  onClick={closeAndReturnFocus}
                  className="size-7"
                >
                  <XIcon className="size-4" />
                </Button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                {loading ? (
                  <p
                    role="status"
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                    Loading versions...
                  </p>
                ) : error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : !data || data.revisions.length === 0 ? (
                  <div className="rounded-xl border border-dashed px-4 py-10 text-center">
                    <p className="font-medium">No saved versions yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Edit the title, content, or tags and a version will be
                      saved automatically. The latest {data?.limit ?? 30} versions
                      are kept for {data?.retentionDays ?? 30} days.
                    </p>
                  </div>
                ) : (
                  <ol className="space-y-3">
                    {data.revisions.map((revision, index) => (
                      <li
                        key={revision.id}
                        className="rounded-xl border bg-muted/30 px-4 py-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-words font-sans text-sm font-semibold">
                              {revision.title || "Untitled note"}
                            </p>
                            <p
                              className="mt-1 text-xs text-muted-foreground"
                              suppressHydrationWarning
                              data-revision-date=""
                            >
                              {index === 0 ? "Latest · " : ""}
                              {formatRelativeDate(revision.createdAt)}
                              {revision.tags.length > 0
                                ? ` · #${revision.tags.join(" #")}`
                                : ""}
                              <span className="sr-only">
                                {" "}
                                ({new Date(revision.createdAt).toLocaleString()})
                              </span>
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void restore(revision.id)}
                            disabled={restoringId !== null}
                          >
                            {restoringId === revision.id ? (
                              <LoaderCircleIcon
                                className="size-4 animate-spin"
                                aria-hidden
                              />
                            ) : (
                              <RotateCcwIcon aria-hidden />
                            )}
                            Restore
                          </Button>
                        </div>
                        <details className="mt-3">
                          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                            View content
                          </summary>
                          <div className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-background/70 p-3">
                            <MarkdownPreview
                              content={revision.content || "_No content._"}
                              className="text-sm"
                            />
                          </div>
                        </details>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
