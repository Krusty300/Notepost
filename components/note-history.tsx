"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  CheckIcon,
  HistoryIcon,
  LoaderCircleIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { diffNoteLines, summarizeNoteChanges } from "@/lib/note-diff";
import {
  taskPropertySummary,
  visibleTags,
} from "@/lib/note-properties";
import {
  formatExactDate,
  formatRelativeDate,
  type Note,
  type NoteRevision,
  type RevisionsResponse,
} from "@/lib/notes-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const CURRENT = "current";

type NoteHistoryProps = {
  noteId: string;
  noteTitle: string;
  currentNote?: Note;
  onRestored: (note: Note) => void;
  /** Loads a revision into the editor without replacing the saved note. */
  onRestoreDraft?: (revision: NoteRevision) => void;
  /** Controlled by the note actions menu when used without a trigger. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

function ChangeSummary({ changes }: { changes: string[] }) {
  if (changes.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground">No content changes</p>
    );
  }

  return (
    <div className="flex flex-wrap gap-1" data-note-change-summary="">
      {changes.map((change) => (
        <span
          key={change}
          className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
        >
          {change}
        </span>
      ))}
    </div>
  );
}

export function NoteHistory({
  noteId,
  noteTitle,
  currentNote,
  onRestored,
  onRestoreDraft,
  open: controlledOpen,
  onOpenChange,
  trigger = true,
  returnFocusRef,
}: NoteHistoryProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );
  const [data, setData] = useState<RevisionsResponse | null>(null);
  const [loading, setLoading] = useState(open);
  const [error, setError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<NoteRevision | null>(
    null,
  );
  const [restored, setRestored] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState(CURRENT);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  const closeAndReturnFocus = useCallback(() => {
    (returnFocusRef?.current ?? triggerRef.current)?.focus({
      preventScroll: true,
    });
    setOpen(false);
  }, [returnFocusRef, setOpen]);

  const openAndLoad = () => {
    setData(null);
    setError(null);
    setPendingRestore(null);
    setRestored(false);
    setCompareMode(false);
    setLoading(true);
    setOpen(true);
  };

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: true,
    onEscape: closeAndReturnFocus,
  });

  const loadRevisions = useCallback(
    async (signal?: AbortSignal) => {
      const response = await fetch(`/api/notes/${noteId}/revisions`, {
        signal,
      });
      if (!response.ok) throw new Error("Could not load version history.");
      const payload = (await response.json()) as RevisionsResponse;
      if (!signal?.aborted) setData(payload);
      return payload;
    },
    [noteId],
  );

  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    void (async () => {
      try {
        setLoading(true);
        setError(null);
        await loadRevisions(controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Could not load version history.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [loadRevisions, open]);

  const revisions = data?.revisions ?? [];
  const selectedFromId =
    fromId && revisions.some((revision) => revision.id === fromId)
      ? fromId
      : (revisions[1]?.id ?? revisions[0]?.id ?? "");
  const selectedToId =
    toId === CURRENT || revisions.some((revision) => revision.id === toId)
      ? toId
      : CURRENT;

  const currentSnapshot = useMemo(
    () => ({
      title: currentNote?.title ?? noteTitle,
      content: currentNote?.content ?? "",
      tags: currentNote?.tags ?? [],
    }),
    [currentNote, noteTitle],
  );

  function snapshotFor(id: string) {
    if (id === CURRENT) return currentSnapshot;
    const revision = data?.revisions.find((item) => item.id === id);
    if (!revision) return null;
    return {
      title: revision.title,
      content: revision.content,
      tags: revision.tags,
    };
  }

  const fromSnapshot = snapshotFor(selectedFromId);
  const toSnapshot = snapshotFor(selectedToId);
  const diffRows = useMemo(
    () =>
      fromSnapshot && toSnapshot
        ? diffNoteLines(fromSnapshot.content, toSnapshot.content)
        : [],
    [fromSnapshot, toSnapshot],
  );
  const compareSummary = useMemo(
    () =>
      fromSnapshot && toSnapshot
        ? summarizeNoteChanges(fromSnapshot, toSnapshot)
        : [],
    [fromSnapshot, toSnapshot],
  );
  const pendingSummary = pendingRestore
    ? summarizeNoteChanges(pendingRestore, currentSnapshot)
    : [];

  function startCompare(revision?: NoteRevision) {
    const revisions = data?.revisions ?? [];
    if (revision) setFromId(revision.id);
    else if (!fromId) setFromId(revisions[1]?.id ?? revisions[0]?.id ?? "");
    setToId(CURRENT);
    setCompareMode(true);
    setPendingRestore(null);
  }

  async function confirmRestore() {
    if (!pendingRestore || restoringId) return;
    const revisionId = pendingRestore.id;
    setRestoringId(revisionId);
    setError(null);

    try {
      const response = await fetch(
        `/api/notes/${noteId}/revisions/${revisionId}/restore`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("Could not restore that version.");
      onRestored((await response.json()) as Note);
      setPendingRestore(null);
      setRestored(true);
      await loadRevisions();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore that version.",
      );
    } finally {
      setRestoringId(null);
    }
  }

  async function undoRestore() {
    const previous = data?.revisions[0];
    if (!previous || restoringId) return;
    setRestoringId(`undo:${previous.id}`);
    setError(null);

    try {
      const response = await fetch(
        `/api/notes/${noteId}/revisions/${previous.id}/restore`,
        { method: "POST" },
      );
      if (!response.ok) throw new Error("Could not undo that restore.");
      onRestored((await response.json()) as Note);
      setRestored(false);
      await loadRevisions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo that restore.");
    } finally {
      setRestoringId(null);
    }
  }

  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + viewport.height / 2,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(680, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - 24),
  };

  return (
    <>
      {trigger ? (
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
      ) : null}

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

              <ScrollSlider className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
                {error ? (
                  <p role="alert" className="mb-3 text-sm text-destructive">
                    {error}
                  </p>
                ) : null}

                {restored ? (
                  <div
                    role="status"
                    data-note-history-restored=""
                    className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm"
                  >
                    <CheckIcon
                      className="size-4 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                    <span className="flex-1">Version restored.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={restoringId !== null}
                      onClick={() => void undoRestore()}
                    >
                      {restoringId ? (
                        <LoaderCircleIcon
                          className="size-4 animate-spin"
                          aria-hidden
                        />
                      ) : (
                        <RotateCcwIcon aria-hidden />
                      )}
                      Undo
                    </Button>
                  </div>
                ) : null}

                {pendingRestore ? (
                  <section
                    data-note-history-confirm=""
                    className="rounded-xl border bg-muted/30 p-4"
                  >
                    <p className="text-sm font-semibold">Restore this version?</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      The saved note will be replaced. A version of the current
                      note is saved first so you can undo this restore.
                    </p>
                    <div className="mt-3">
                      <ChangeSummary changes={pendingSummary} />
                    </div>
                    <ScrollSlider
                      size="sm"
                      className="mt-3 max-h-48 overflow-y-auto rounded-lg bg-background/70 p-3"
                    >
                      <MarkdownPreview
                        content={pendingRestore.content || "_No content._"}
                        className="text-sm"
                      />
                    </ScrollSlider>
                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={restoringId !== null}
                        onClick={() => setPendingRestore(null)}
                      >
                        Cancel
                      </Button>
                      {onRestoreDraft ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={restoringId !== null}
                          onClick={() => {
                            const revision = pendingRestore;
                            setPendingRestore(null);
                            onRestoreDraft(revision);
                            closeAndReturnFocus();
                          }}
                        >
                          Open as draft
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        disabled={restoringId !== null}
                        onClick={() => void confirmRestore()}
                      >
                        {restoringId === pendingRestore.id ? (
                          <LoaderCircleIcon
                            className="size-4 animate-spin"
                            aria-hidden
                          />
                        ) : (
                          <RotateCcwIcon aria-hidden />
                        )}
                        Restore now
                      </Button>
                    </div>
                  </section>
                ) : loading ? (
                  <p
                    role="status"
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                  >
                    <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                    Loading versions...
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
                ) : compareMode ? (
                  <section data-note-history-compare="" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">Compare versions</p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCompareMode(false)}
                      >
                        Back to list
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="grid gap-1 text-[11px] text-muted-foreground">
                        From
                        <select
                          aria-label="Compare from version"
                          value={selectedFromId}
                          onChange={(event) => setFromId(event.target.value)}
                          className="min-h-9 w-full rounded-lg border bg-background px-2 text-xs text-foreground"
                        >
                          {data.revisions.map((revision, index) => (
                            <option key={revision.id} value={revision.id}>
                              {index === 0 ? "Latest · " : ""}
                              {formatRelativeDate(revision.createdAt)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-1 text-[11px] text-muted-foreground">
                        To
                        <select
                          aria-label="Compare to version"
                          value={selectedToId}
                          onChange={(event) => setToId(event.target.value)}
                          className="min-h-9 w-full rounded-lg border bg-background px-2 text-xs text-foreground"
                        >
                          <option value={CURRENT}>Current note</option>
                          {data.revisions.map((revision, index) => (
                            <option key={revision.id} value={revision.id}>
                              {index === 0 ? "Latest · " : ""}
                              {formatRelativeDate(revision.createdAt)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {selectedFromId === selectedToId ? (
                      <p className="text-sm text-muted-foreground">
                        Choose two different versions to see a diff.
                      </p>
                    ) : (
                      <>
                        <ChangeSummary changes={compareSummary} />
                        <ScrollSlider
                          size="sm"
                          className="max-h-72 overflow-auto rounded-lg border bg-background/70 p-2 font-mono text-xs"
                        >
                          {diffRows.map((row, index) => (
                            <div
                              key={`${index}-${row.type}`}
                              data-note-diff-line={row.type}
                              className={cnDiffClass(row.type)}
                            >
                              <span aria-hidden className="inline-block w-3">
                                {row.type === "added"
                                  ? "+"
                                  : row.type === "removed"
                                    ? "-"
                                    : " "}
                              </span>
                              {row.text || "\u00a0"}
                            </div>
                          ))}
                        </ScrollSlider>
                      </>
                    )}
                  </section>
                ) : (
                  <ol className="space-y-3">
                    {data.revisions.map((revision, index) => {
                      const displayTags = visibleTags(revision.tags);
                      const summary = taskPropertySummary(revision.tags);
                      const changes = summarizeNoteChanges(
                        revision,
                        currentSnapshot,
                      );

                      return (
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
                                {displayTags.length > 0
                                  ? ` · #${displayTags.join(" #")}`
                                  : summary
                                    ? ` · ${summary}`
                                    : ""}
                                <span className="sr-only">
                                  {" "}
                                  ({formatExactDate(revision.createdAt)})
                                </span>
                              </p>
                              <div className="mt-2">
                                <ChangeSummary changes={changes} />
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                aria-label={`Compare version from ${formatExactDate(revision.createdAt)}`}
                                onClick={() => startCompare(revision)}
                              >
                                Compare
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-label={`Restore version from ${formatExactDate(revision.createdAt)}`}
                                disabled={restoringId !== null}
                                onClick={() => {
                                  setRestored(false);
                                  setPendingRestore(revision);
                                }}
                              >
                                <RotateCcwIcon aria-hidden />
                                Restore
                              </Button>
                            </div>
                          </div>
                          <details className="mt-3">
                            <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                              View content
                            </summary>
                            <ScrollSlider
                              size="sm"
                              className="mt-2 max-h-48 overflow-y-auto rounded-lg bg-background/70 p-3"
                            >
                              <MarkdownPreview
                                content={revision.content || "_No content._"}
                                className="text-sm"
                              />
                            </ScrollSlider>
                          </details>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </ScrollSlider>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

function cnDiffClass(type: "context" | "added" | "removed") {
  if (type === "added") {
    return "whitespace-pre-wrap rounded bg-emerald-500/10 px-1 text-emerald-700 dark:text-emerald-300";
  }
  if (type === "removed") {
    return "whitespace-pre-wrap rounded bg-destructive/10 px-1 text-destructive line-through";
  }
  return "whitespace-pre-wrap px-1 text-muted-foreground";
}
