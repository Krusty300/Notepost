"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ClockIcon,
  ImageIcon,
  ListIcon,
  Maximize2Icon,
  Minimize2Icon,
  PinIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";

import { ImageLightbox, type LightboxImage } from "@/components/image-lightbox";
import { MarkdownPreview } from "@/components/markdown-preview";
import { NoteDetailActionsMenu } from "@/components/note-detail-actions-menu";
import { useNoteDetailPanelClose } from "@/components/note-detail-panel";
import { NoteImageThumb } from "@/components/note-image-thumb";
import { type NotePropertiesPatch } from "@/components/note-properties-panel";
import { ThemeToggle } from "@/components/theme-toggle";
import { type TaskPropertyField } from "@/components/task-form-popover";
import { TaskPropertyBadges } from "@/components/task-property-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time-field";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { noteResponseSchema, readApiError, readApiJson } from "@/lib/api-response";
import { noteCalendarEvent } from "@/lib/calendar";
import { toggleMarkdownChecklist } from "@/lib/checklists";
import {
  type NoteDetailLink,
  type NoteDetailPagerScope,
  type NoteDetailReference,
} from "@/lib/note-detail-shared";
import {
  readFocusMode,
  readNoteScroll,
  subscribeToFocusMode,
  writeFocusMode,
  writeNoteScroll,
} from "@/lib/note-reading";
import {
  dispatchNoteDeleted,
  dispatchNoteUpdated,
} from "@/lib/note-events";
import {
  buildNoteArchive,
  imageDataUrl,
  markdownToPlainText,
  noteToHtml,
} from "@/lib/note-export";
import {
  markdownFileName,
  noteToMarkdown,
} from "@/lib/notes-files";
import {

  countWords,
  formatExactDate,
  formatRelativeDate,
  NOTES_DRAFT_KEY,
  type Note,
  type NoteRevision,
  type Notebook,
} from "@/lib/notes-shared";
import {
  advanceRecurrence,
  formatTemporalLabel,
  isNoteComplete,
  localDateTimeValue,
  readNoteProperties,
  snoozeLabel,
  visibleTags,
  writeKindPropertyTags,
  writePropertyTags,
  type NotePropertyPatch,
  type SnoozeDuration,
} from "@/lib/note-properties";
import {
  moveOccurrence,
  nextOccurrence,
  skipOccurrence,
  snoozeWithHistory,
} from "@/lib/reminder-scheduling";
import { buildNoteToc, type NoteTocItem } from "@/lib/note-toc";
import {
  extractImageIds,
  getImageAlt,
  imageUrl,
  replaceImageUrls,
  stripImageReferences,
} from "@/lib/images-shared";
import type { WikiLinkMap } from "@/lib/wiki-links";
import { cn } from "@/lib/utils";

export type NoteDetailViewProps = {
  userId: string;
  note: Note;
  notebooks: Notebook[];
  notebookName: string | null;
  shareActive: boolean;
  shareExpiresAt: string | null;
  previous: NoteDetailLink | null;
  next: NoteDetailLink | null;
  pagerScope: NoteDetailPagerScope;
  related: NoteDetailReference[];
  backlinks: NoteDetailReference[];
  wikiLinks: WikiLinkMap;
  variant?: "page" | "panel";
  onClose?: () => void;
};

type NotePatch = Partial<
  Pick<Note, "title" | "content" | "notebookId" | "tags" | "pinned">
>;

type DetailTool = "toc" | "find" | null;

type TaskStatsView = {
  total: number;
  currentStreak: number;
  longestStreak: number;
  completionsThisWeek: number;
  lastCompletedAt: string | null;
};

const REFERENCE_REASON_LABELS: Record<NoteDetailReference["reason"], string> = {
  notebook: "Same notebook",
  tag: "Shared tag",
  backlink: "Links here",
};

type TextMatch = { node: Text; start: number };

function downloadFile(
  contents: BlobPart,
  filename: string,
  mimeType = "text/markdown;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([contents], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function notePreviewElement() {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLElement>(
    "[data-note-detail-article] .markdown-preview",
  );
}

function htmlFileName(title: string) {
  return `${markdownFileName(title, new Set()).replace(/\.md$/, "")}.html`;
}

/** Force a document navigation so full-page reading links bypass the panel interceptor. */
function navigateFullPage(path: string) {
  const anchor = document.createElement("a");
  anchor.href = path;
  anchor.click();
}

function calendarFileName(title: string) {
  const slug = title
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${slug || "note"}.ics`;
}

function valuesEqual(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right);
}

type DetailNavLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  /** Panel links stay soft; full-page links avoid the intercepted route. */
  soft: boolean;
};

function DetailNavLink({ href, soft, ...props }: DetailNavLinkProps) {
  if (soft) return <Link href={href} {...props} />;
  return <a href={href} {...props} />;
}

function findTextMatches(root: HTMLElement, query: string): TextMatch[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const matches: TextMatch[] = [];
  let node = walker.nextNode();

  while (node) {
    const text = node as Text;
    const haystack = text.data.toLocaleLowerCase();
    let from = 0;
    let index = haystack.indexOf(query, from);

    while (index >= 0) {
      matches.push({ node: text, start: index });
      from = index + query.length;
      index = haystack.indexOf(query, from);
    }
    node = walker.nextNode();
  }

  return matches;
}

/**
 * Shared note detail content. The full page and the intercepted side panel
 * render the same actions, state, and Markdown body; only their shell differs.
 */
export function NoteDetailView({
  userId,
  note,
  notebooks,
  notebookName,
  shareActive,
  shareExpiresAt,
  previous,
  next,
  pagerScope,
  related,
  backlinks,
  wikiLinks,
  variant = "page",
  onClose,
}: NoteDetailViewProps) {
  const router = useRouter();
  const panelClose = useNoteDetailPanelClose();
  const [current, setCurrent] = useState(note);
  const [busy, setBusy] = useState(false);
  const [propertiesBusy, setPropertiesBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingImageId, setRemovingImageId] = useState<string | null>(null);
  const [lightboxImageId, setLightboxImageId] = useState<string | null>(null);
  const lightboxReturnRef = useRef<HTMLButtonElement | null>(null);
  const [tool, setTool] = useState<DetailTool>(null);
  const [findQuery, setFindQuery] = useState("");
  const [findIndex, setFindIndex] = useState(0);
  const [findCount, setFindCount] = useState(0);
  const [propertiesField, setPropertiesField] =
    useState<TaskPropertyField | null>(null);
  const [checklistUndo, setChecklistUndo] = useState<{
    content: string;
    noteId: string;
  } | null>(null);
  const [taskStats, setTaskStats] = useState<TaskStatsView | null>(null);
  const [moveTarget, setMoveTarget] = useState<string | null>(null);
  const [readingProgress, setReadingProgress] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const findReturnRef = useRef<HTMLElement | null>(null);
  const tocReturnRef = useRef<HTMLElement | null>(null);
  const patchingRef = useRef(false);
  const currentRef = useRef(note);
  const scrollReadyRef = useRef(false);
  const navigatingRef = useRef(false);

  // Handlers need the latest optimistic note without making ref writes part of
  // render. Effects are the safe place to publish rendered values to refs.
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  // Test-visible hydration marker; client-only shortcuts and progress handling
  // are ready once this attribute is present.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.setAttribute("data-note-ready", "");
    return () => root.removeAttribute("data-note-ready");
  }, []);

  const isPanel = variant === "panel";
  // useSyncExternalStore reads localStorage after hydration without a synchronous
  // setState effect, so a saved preference never causes a hydration mismatch.
  const focusMode = useSyncExternalStore(
    subscribeToFocusMode,
    () => readFocusMode(userId, note.id),
    () => false,
  );
  const isReader = focusMode && !isPanel;

  const toggleFocusMode = useCallback(() => {
    writeFocusMode(userId, currentRef.current.id, !focusMode);
  }, [focusMode, userId]);

  const persistScroll = useCallback(() => {
    if (isPanel || !scrollReadyRef.current || navigatingRef.current) return;
    writeNoteScroll(userId, currentRef.current.id, window.scrollY);
  }, [isPanel, userId]);

  const beginNavigation = useCallback(() => {
    persistScroll();
    navigatingRef.current = true;
  }, [persistScroll]);

  // Next scrolls to the top on client navigation. Restore the saved offset one
  // frame later, once the new article has been laid out.
  useEffect(() => {
    if (isPanel) return;

    scrollReadyRef.current = false;
    navigatingRef.current = false;
    const saved = readNoteScroll(userId, note.id);
    const frame = requestAnimationFrame(() => {
      if (saved !== null) window.scrollTo({ top: saved, behavior: "auto" });
      scrollReadyRef.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [isPanel, userId, note.id]);

  useEffect(() => {
    if (isPanel) return;

    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        persistScroll();
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    // Plain links and J/K intentionally use full document navigations so they
    // never get caught by the intercepted panel route.
    window.addEventListener("pagehide", persistScroll);
    window.addEventListener("beforeunload", persistScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persistScroll);
      window.removeEventListener("beforeunload", persistScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isPanel, persistScroll]);

  useEffect(() => {
    if (isPanel) return;

    let frame = 0;
    function measure() {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const value = max <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / max));
      setReadingProgress(value);
    }
    function onScrollOrResize() {
      if (frame) return;
      frame = requestAnimationFrame(measure);
    }

    measure();
    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [isPanel, current.content]);

  const imageIds = useMemo(() => extractImageIds(current.content), [current.content]);
  // Image markdown is kept in the stored note, but the reading view moves every
  // attachment into the media rail so the article stays focused on the text.
  const previewContent = useMemo(
    () =>
      imageIds.reduce(
        (content, id) => stripImageReferences(content, id),
        current.content,
      ),
    [current.content, imageIds],
  );
  const lightboxImages = useMemo<LightboxImage[]>(
    () =>
      imageIds.map((id) => ({
        id,
        alt: getImageAlt(current.content, id) || "Note attachment",
      })),
    [current.content, imageIds],
  );
  // Store the id rather than an index so switching notes or removing an image
  // closes the viewer naturally when that id is no longer in the current note.
  const lightboxIndex = lightboxImageId
    ? lightboxImages.findIndex((image) => image.id === lightboxImageId)
    : -1;
  const setLightboxIndex = useCallback(
    (index: number | null) => {
      if (index === null) {
        const tile = lightboxReturnRef.current;
        if (tile?.isConnected) tile.focus({ preventScroll: true });
      }
      setLightboxImageId(
        index === null || index < 0 || index >= lightboxImages.length
          ? null
          : lightboxImages[index].id,
      );
    },
    [lightboxImages],
  );
  const words = countWords(current.content);
  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  const properties = useMemo(
    () => readNoteProperties(current.tags),
    [current.tags],
  );
  const editableKind = properties.kind === "note" ? null : properties.kind;
  const toc = useMemo(() => buildNoteToc(current.content), [current.content]);
  const hasSnoozeHistory = !isReader && !isPanel && properties.snoozeHistory.length > 0;
  const hasPanelRail = imageIds.length > 0;
  const hasPageRail = imageIds.length > 0 || toc.length > 0 || hasSnoozeHistory;
  const normalizedFind = findQuery.trim().toLocaleLowerCase();

  const activeNotebookName = current.notebookId
    ? (notebooks.find((item) => item.id === current.notebookId)?.name ??
      notebookName)
    : null;
  const calendarEvent = useMemo(
    () => noteCalendarEvent(current, properties),
    [current, properties],
  );
  const upcoming = nextOccurrence(properties);
  const resolvedMoveTarget = moveTarget ?? upcoming?.value ?? localDateTimeValue();

  const statsEligible = properties.kind !== "note" && Boolean(properties.recurrence);

  useEffect(() => {
    if (!statsEligible) return;
    let cancelled = false;
    void fetch(`/api/notes/${current.id}/task-stats`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: TaskStatsView | null) => {
        if (!cancelled) setTaskStats(data);
      })
      .catch(() => {
        if (!cancelled) setTaskStats(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    current.id,
    properties.completedAt,
    properties.kind,
    properties.recurrence,
    statsEligible,
  ]);

  function scrollBehavior() {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
  }

  function scrollToHeading(id: string, trigger: HTMLElement) {
    // The same preview can also be mounted behind the panel, so scope the
    // lookup to the detail view that owns the clicked TOC entry.
    trigger
      .closest("[data-note-detail-view]")
      ?.querySelector<HTMLElement>(`#${CSS.escape(id)}`)
      ?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }

  function showMatch(index: number) {
    const root = contentRef.current;
    if (!root || !normalizedFind) return;

    const matches = findTextMatches(root, normalizedFind);
    if (matches.length === 0) return;

    const targetIndex = ((index % matches.length) + matches.length) % matches.length;
    const match = matches[targetIndex];
    const range = document.createRange();
    range.setStart(match.node, match.start);
    range.setEnd(match.node, match.start + normalizedFind.length);

    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    match.node.parentElement?.scrollIntoView({
      behavior: scrollBehavior(),
      block: "center",
    });
    setFindIndex(targetIndex);
  }

  const closePanel = useCallback(() => {
    if (onClose) {
      onClose();
      return;
    }
    panelClose?.();
  }, [onClose, panelClose]);

  const syncSavedNote = useCallback(
    (saved: Note) => {
      setCurrent(saved);
      if (isPanel) dispatchNoteUpdated(saved);
    },
    [isPanel],
  );

  const closeTool = useCallback((returnFocus?: HTMLElement | null) => {
    setTool(null);
    setFindQuery("");
    setFindIndex(0);
    if (returnFocus) {
      requestAnimationFrame(() => returnFocus.focus({ preventScroll: true }));
    }
  }, []);

  const openToc = useCallback((returnFocus?: HTMLElement | null) => {
    tocReturnRef.current = returnFocus ?? null;
    setTool("toc");
  }, []);

  const openFind = useCallback((returnFocus?: HTMLElement | null) => {
    findReturnRef.current = returnFocus ?? null;
    setTool("find");
  }, []);

  const closeContents = useCallback(() => {
    closeTool(tocReturnRef.current);
  }, [closeTool]);

  const closeFind = useCallback(() => {
    closeTool(findReturnRef.current);
  }, [closeTool]);

  useEffect(() => {
    const root = contentRef.current;
    const count =
      normalizedFind && root ? findTextMatches(root, normalizedFind).length : 0;
    setFindCount(count);
    setFindIndex((currentIndex) => Math.min(currentIndex, Math.max(0, count - 1)));
  }, [current.content, normalizedFind, tool]);

  useEffect(() => {
    if (tool !== "find") return;
    const frame = requestAnimationFrame(() =>
      findInputRef.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [tool]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const active = document.activeElement;
      const overlayOpen = Boolean(
        document.querySelector(
          "[data-note-actions-menu], [data-note-properties-dialog], [data-combobox-panel], [data-calendar-panel], [data-note-image-lightbox]",
        ),
      );
      const editable =
        active instanceof HTMLElement &&
        (active.matches("input, textarea, select, [contenteditable='true']") ||
          Boolean(
            active.closest(
              "[data-note-actions-menu], [data-note-properties-dialog]",
            ),
          ));

      if (tool === "find") {
        if (event.key === "Escape" && !overlayOpen) {
          event.preventDefault();
          // The panel's outer focus trap listens on the same key; it must not
          // close the whole panel while the reader is clearing a search.
          event.stopImmediatePropagation();
          closeTool(findReturnRef.current);
        }
        return;
      }

      if (tool === "toc" && event.key === "Escape" && !overlayOpen) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeTool(tocReturnRef.current);
        return;
      }

      if (editable || overlayOpen) return;

      if (
        !isPanel &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const key = event.key.toLocaleLowerCase();
        if (key === "j" && next) {
          event.preventDefault();
          beginNavigation();
          if (isPanel) router.push(`/notes/${next.id}`);
          else navigateFullPage(`/notes/${next.id}`);
          return;
        }
        if (key === "k" && previous) {
          event.preventDefault();
          beginNavigation();
          if (isPanel) router.push(`/notes/${previous.id}`);
          else navigateFullPage(`/notes/${previous.id}`);
          return;
        }
      }

      const isSlash =
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey;
      const isFindShortcut =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f";
      if (!isSlash && !isFindShortcut) return;

      const inNote = active instanceof Node && Boolean(rootRef.current?.contains(active));
      if (!inNote && !isFindShortcut) return;

      event.preventDefault();
      openFind(active instanceof HTMLElement ? active : null);
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [beginNavigation, closeTool, isPanel, next, openFind, previous, router, tool]);

  const patchNote = useCallback(
    async (
      patch: NotePatch,
      errorMessage: string,
      expectedUpdatedAt?: string,
    ): Promise<Note | null> => {
      const source = currentRef.current;
      if (patchingRef.current || busy) return null;

      const normalized: NotePatch = { ...patch };
      if (patch.tags) normalized.tags = writePropertyTags(patch.tags, {});
      const keys = Object.keys(normalized) as Array<keyof NotePatch>;
      if (keys.length === 0) return null;
      if (keys.every((key) => valuesEqual(normalized[key], source[key]))) {
        return null;
      }

      patchingRef.current = true;
      setPropertiesBusy(true);
      setError(null);

      const previous = Object.fromEntries(
        keys.map((key) => [key, source[key]]),
      ) as NotePatch;
      setCurrent((value) => ({ ...value, ...normalized }));

      try {
        const response = await fetch(`/api/notes/${source.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...normalized,
            ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
          }),
        });

        if (!response.ok) {
          throw new Error(await readApiError(response, errorMessage));
        }

        const saved = await readApiJson(
          response,
          noteResponseSchema,
          errorMessage,
        );
        syncSavedNote(saved);
        return saved;
      } catch (err) {
        setCurrent((value) => ({ ...value, ...previous }));
        setError(err instanceof Error ? err.message : errorMessage);
        return null;
      } finally {
        patchingRef.current = false;
        setPropertiesBusy(false);
      }
    },
    [busy, syncSavedNote],
  );

  const updateProperties = useCallback(
    (patch: NotePropertiesPatch) => {
      void patchNote(patch, "Could not update the note properties.");
    },
    [patchNote],
  );

  async function togglePin() {
    if (busy || propertiesBusy) return;
    await patchNote(
      { pinned: !currentRef.current.pinned },
      "Could not update the note.",
    );
  }

  const openProperties = useCallback((field?: TaskPropertyField) => {
    setPropertiesField(field ?? null);
  }, []);

  function openBadgeField(key: string) {
    if (
      key === "status" ||
      key === "priority" ||
      key === "due" ||
      key === "remind"
    ) {
      openProperties(key);
      return;
    }
    openProperties();
  }

  function quickPropertyPatch(patch: Parameters<typeof writeKindPropertyTags>[1]) {
    if (!editableKind) return;
    updateProperties({
      tags: writeKindPropertyTags(currentRef.current.tags, patch, editableKind),
    });
  }

  function markDone() {
    const patch: NotePropertyPatch = {
      status: "done",
      completedAt: localDateTimeValue(),
    };
    if (properties.recurrence) {
      const next = advanceRecurrence(properties);
      if (next) {
        patch.remindAt = next;
        patch.snooze = null;
      }
    }
    quickPropertyPatch(patch);
  }

  function applySnooze(duration: SnoozeDuration) {
    updateProperties({
      tags: snoozeWithHistory(currentRef.current.tags, duration),
    });
  }

  function snoozeOneDay() {
    applySnooze("1d");
  }

  function clearSnoozeHistory() {
    quickPropertyPatch({ snoozeLog: [] });
  }

  function skipNextOccurrence() {
    if (!upcoming) return;
    updateProperties({
      tags: skipOccurrence(currentRef.current.tags, upcoming.value),
    });
    setMoveTarget(null);
  }

  function moveNextOccurrence() {
    if (!upcoming || !resolvedMoveTarget || resolvedMoveTarget === upcoming.value) {
      return;
    }
    updateProperties({
      tags: moveOccurrence(
        currentRef.current.tags,
        upcoming.value,
        resolvedMoveTarget,
      ),
    });
    setMoveTarget(null);
  }

  function addToCalendar() {
    if (!calendarEvent) return;
    downloadFile(
      calendarEvent,
      calendarFileName(current.title),
      "text/calendar;charset=utf-8",
    );
  }

  const toggleChecklist = useCallback(
    (line: number, checked: boolean) => {
      const before = currentRef.current.content;
      const next = toggleMarkdownChecklist(before, line, checked);
      if (next === before) return;

      setChecklistUndo({ content: before, noteId: currentRef.current.id });
      void patchNote(
        { content: next },
        "Could not update the checklist.",
        currentRef.current.updatedAt,
      ).then((saved) => {
        if (!saved) setChecklistUndo(null);
      });
    },
    [patchNote],
  );

  async function undoChecklist() {
    if (!checklistUndo) return;
    const saved = await patchNote(
      { content: checklistUndo.content },
      "Could not undo the checklist change.",
      currentRef.current.updatedAt,
    );
    if (saved) setChecklistUndo(null);
  }

  const checklist = useMemo(
    () => ({
      disabled: busy || propertiesBusy,
      onToggle: toggleChecklist,
    }),
    [busy, propertiesBusy, toggleChecklist],
  );

  function editNote() {
    router.push(`/notes/${current.id}/edit`);
  }

  function restoreRevisionToDraft(revision: NoteRevision) {
    // The live editor owns draft persistence. Seed it with the selected
    // version so the panel opens in review mode without saving it yet.
    try {
      localStorage.setItem(
        NOTES_DRAFT_KEY,
        JSON.stringify({
          title: revision.title,
          content: revision.content,
          tags: [...revision.tags].join(", "),
          notebookId: current.notebookId,
          editingId: current.id,
          updatedAt: current.updatedAt,
          stagedImageRemovals: [],
        }),
      );
    } catch {
      // The editor still opens; only the prefilled revision is skipped.
    }
    router.push(`/notes/${current.id}/edit`);
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(noteToMarkdown(current));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the note to your clipboard.");
    }
  }

  function downloadMarkdown() {
    const used = new Set<string>();
    downloadFile(noteToMarkdown(current), markdownFileName(current.title, used));
  }

  async function copyPlainText() {
    const preview = notePreviewElement();
    const text = preview?.innerText.trim() || markdownToPlainText(current.content);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 1800);
    } catch {
      setError("Could not copy the note to your clipboard.");
    }
  }

  async function downloadArchive() {
    setError(null);
    try {
      const archive = await buildNoteArchive(current);
      downloadFile(
        archive,
        `${markdownFileName(current.title, new Set()).replace(/\.md$/, "")}.zip`,
        "application/zip",
      );
    } catch {
      setError("Could not export the note with its images.");
    }
  }

  async function downloadHtml() {
    setError(null);
    try {
      const dataUrls: Record<string, string> = {};
      const images: { src: string; alt: string }[] = [];

      await Promise.all(
        extractImageIds(current.content).map(async (id) => {
          try {
            const src = await imageDataUrl(id);
            dataUrls[id] = src;
            images.push({ src, alt: getImageAlt(current.content, id) });
          } catch {
            // Keep the note export usable if one attachment is unavailable.
          }
        }),
      );

      const bodyHtml = replaceImageUrls(
        notePreviewElement()?.innerHTML ?? "",
        (id) => dataUrls[id],
      );
      downloadFile(
        noteToHtml(current, bodyHtml, images),
        htmlFileName(current.title),
        "text/html;charset=utf-8",
      );
    } catch {
      setError("Could not export the note as HTML.");
    }
  }

  function printNote() {
    document.body.classList.add("note-printing");
    const cleanup = () => {
      document.body.classList.remove("note-printing");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    setTimeout(cleanup, 1000);
  }

  async function deleteNote() {
    if (
      !window.confirm(
        `Move “${current.title || "Untitled note"}” to trash? You can restore it later.`,
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Could not move the note to trash.");

      if (isPanel) {
        dispatchNoteDeleted(current.id);
        closePanel();
        return;
      }

      router.push("/notes");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not move the note to trash.",
      );
      setBusy(false);
    }
  }

  async function removeImage(id: string) {
    if (removingImageId) return;

    setRemovingImageId(id);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: stripImageReferences(current.content, id),
        }),
      });

      if (!response.ok) throw new Error("Could not remove the image.");

      syncSavedNote((await response.json()) as Note);

      const deletion = await fetch(`/api/images/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ noteId: current.id }),
      });
      if (!deletion.ok) {
        setError("Image reference removed, but the stored file could not be deleted.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the image.");
    } finally {
      setRemovingImageId(null);
    }
  }

  function handleRestored(restored: Note) {
    syncSavedNote(restored);
    setError(null);
    if (!isPanel) router.refresh();
  }

  function renderNoteImages(compact = false) {
    if (imageIds.length === 0) return null;

    return (
      <section
        aria-label="Note images"
        data-note-images=""
        className={cn(
          "surface-shadow min-w-0 rounded-2xl border bg-card/80 backdrop-blur-sm",
          isPanel ? "p-3" : "p-4",
        )}
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ImageIcon className="size-4 text-surface-accent" aria-hidden />
          Images
          <span className="text-xs font-normal text-muted-foreground">
            {imageIds.length}
          </span>
        </div>
        <ScrollSlider
          orientation="horizontal"
          size="sm"
          data-note-images-strip=""
          className={cn(
            "mt-3 flex gap-2 pb-1 sm:grid sm:overflow-visible sm:pb-0",
            compact ? "sm:grid-cols-1" : "sm:grid-cols-2",
          )}
        >
          {imageIds.map((id, imageIndex) => (
            <div
              key={id}
              data-note-image-item=""
              className="relative aspect-square w-20 shrink-0 overflow-hidden rounded-xl border bg-muted sm:w-full"
            >
              <button
                type="button"
                data-note-image-open=""
                aria-label={`View image ${imageIndex + 1} of ${imageIds.length}`}
                onClick={(event) => {
                  lightboxReturnRef.current = event.currentTarget;
                  setLightboxImageId(id);
                }}
                className="absolute inset-0 cursor-zoom-in focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-surface-accent"
              >
                <Image
                  src={imageUrl(id)}
                  alt={getImageAlt(current.content, id) || "Note attachment"}
                  fill
                  loading="lazy"
                  unoptimized
                  sizes={
                    compact
                      ? "(min-width: 640px) 7rem, 5rem"
                      : "(min-width: 1024px) 10rem, (min-width: 640px) 8rem, 5rem"
                  }
                  className="object-cover"
                />
              </button>
              <button
                type="button"
                onClick={() => void removeImage(id)}
                disabled={removingImageId === id}
                aria-label={`Remove image ${imageIndex + 1}: ${getImageAlt(current.content, id) || "Note attachment"}`}
                className="touch-remove-control absolute inset-x-0 bottom-0 z-10 bg-background/85 py-1 text-[11px] font-medium text-destructive opacity-0 transition focus-visible:opacity-100 motion-reduce:transition-none disabled:opacity-100"
              >
                {removingImageId === id ? "Removing..." : "Remove"}
              </button>
            </div>
          ))}
        </ScrollSlider>
      </section>
    );
  }

  function renderSnoozeHistory() {
    if (!hasSnoozeHistory) return null;

    return (
      <section
        aria-label="Snooze history"
        data-snooze-history=""
        className={cn(
          "surface-shadow min-w-0 rounded-2xl border bg-card/80 backdrop-blur-sm",
          isPanel ? "p-3" : "p-4",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <ClockIcon
              className="size-4 shrink-0 text-surface-accent"
              aria-hidden
            />
            <span className="truncate">Snooze history</span>
          </div>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Clear snooze history"
            title="Clear snooze history"
            data-snooze-history-clear=""
            disabled={busy || propertiesBusy}
            onClick={clearSnoozeHistory}
            className="min-h-11 min-w-11 shrink-0 md:min-h-0 md:min-w-0"
          >
            <XIcon className="size-4" aria-hidden />
          </Button>
        </div>
        <ul className="mt-2 grid gap-1.5">
          {properties.snoozeHistory.map((entry, index) => (
            <li
              key={`${entry.at}-${index}`}
              className="min-w-0 rounded-lg border border-border bg-muted/30 px-2 py-1.5 text-[11px] leading-snug"
            >
              <span className="block font-medium text-foreground">
                {snoozeLabel(entry.duration)}
              </span>
              <span className="mt-0.5 block break-words text-muted-foreground">
                {formatTemporalLabel(entry.at)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  function renderToc(surfaceClassName: string, labelId: string) {
    return (
      <ScrollSlider
        size="sm"
        data-note-detail-toc=""
        aria-labelledby={labelId}
        className={cn(
          "note-preview-enter rounded-xl border bg-card/95 p-3 backdrop-blur-sm",
          surfaceClassName,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <p id={labelId} className="text-xs font-semibold">
            Contents
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Close contents"
            onClick={closeContents}
          >
            <XIcon className="size-4" aria-hidden />
          </Button>
        </div>
        {toc.length > 0 ? (
          <ul className="mt-2 grid min-w-0 grid-cols-1 gap-1">
            {toc.map((heading: NoteTocItem) => (
              <li key={heading.id} className="min-w-0">
                <button
                  type="button"
                  title={heading.text}
                  onClick={(event) =>
                    scrollToHeading(heading.id, event.currentTarget)
                  }
                  className={cn(
                    "block min-w-0 w-full truncate rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted/60",
                    heading.level > 1 && "pl-4",
                    heading.level > 2 && "pl-6",
                  )}
                >
                  {heading.text}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">No headings yet.</p>
        )}
      </ScrollSlider>
    );
  }

  function renderFind(surfaceClassName: string) {
    return (
      <div
        data-note-detail-find=""
        className={cn(
          "note-preview-enter flex items-center gap-2 rounded-xl border bg-card/95 px-3 py-2 backdrop-blur-sm",
          surfaceClassName,
        )}
      >
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          ref={findInputRef}
          aria-label="Find in note"
          value={findQuery}
          placeholder="Find in note"
          onChange={(event) => {
            setFindQuery(event.target.value);
            setFindIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            showMatch(findIndex);
          }}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <span
          aria-live="polite"
          className="whitespace-nowrap text-[11px] text-muted-foreground"
        >
          {!normalizedFind
            ? "Type to find"
            : findCount > 0
              ? `${Math.min(findIndex + 1, findCount)}/${findCount}`
              : "No matches"}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Previous match"
          disabled={findCount === 0}
          onClick={() => showMatch(findIndex - 1)}
        >
          <ChevronUpIcon className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Next match"
          disabled={findCount === 0}
          onClick={() => showMatch(findIndex + 1)}
        >
          <ChevronDownIcon className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Close find"
          onClick={closeFind}
        >
          <XIcon className="size-4" aria-hidden />
        </Button>
      </div>
    );
  }

  function renderReferenceSection(
    items: NoteDetailReference[],
    label: string,
    kind: "related" | "backlinks",
  ) {
    if (items.length === 0) return null;

    return (
      <section
        aria-label={label}
        data-note-reference-section={kind}
        className={cn(
          "surface-shadow rounded-2xl border bg-card/80 backdrop-blur-sm",
          isPanel ? "mt-4 p-3 sm:p-4" : "mt-5 p-4 sm:p-5",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{label}</h2>
          <span className="text-xs text-muted-foreground">{items.length}</span>
        </div>
        <ul className="mt-3 grid gap-2">
          {items.map((item) => (
            <li key={`${kind}-${item.id}`}>
              <DetailNavLink
                href={`/notes/${item.id}`}
                soft={isPanel}
                onClick={beginNavigation}
                data-note-reference-link={kind}
                className="flex min-h-14 items-start gap-3 rounded-lg border border-transparent px-2.5 py-2 text-sm transition-colors hover:border-border hover:bg-muted/60 sm:px-3 sm:py-2.5"
              >
                <NoteImageThumb
                  imageIds={item.imageIds}
                  title={item.title || "Untitled note"}
                  alt={item.imageAlt}
                  className="size-11 sm:size-12"
                />
                <span className="min-w-0 flex-1">
                  <span className="block break-words leading-snug">
                    {item.title || "Untitled note"}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    {REFERENCE_REASON_LABELS[item.reason]}
                  </span>
                </span>
                <ChevronRightIcon
                  className="mt-1 size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </DetailNavLink>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  function renderPager() {
    const scopeLabel =
      pagerScope === "notebook"
        ? "Previous and next notes in this notebook"
        : "Previous and next notes by last updated";

    return (
      <nav
        aria-label="Note pager"
        data-note-pager=""
        className={cn(
          "surface-shadow rounded-2xl border bg-card/80 backdrop-blur-sm",
          isPanel ? "mt-4 p-4" : "mt-5 p-5",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {previous ? (
            <Button asChild variant="ghost" size="sm" className="-ml-2">
              {isPanel ? (
                <Link
                  href={`/notes/${previous.id}`}
                  aria-label={`Previous note: ${previous.title || "Untitled note"}`}
                  data-note-pager-previous=""
                >
                  <ChevronLeftIcon aria-hidden />
                  Previous
                </Link>
              ) : (
                <a
                  href={`/notes/${previous.id}`}
                  aria-label={`Previous note: ${previous.title || "Untitled note"}`}
                  data-note-pager-previous=""
                  onClick={beginNavigation}
                >
                  <ChevronLeftIcon aria-hidden />
                  Previous
                </a>
              )}
            </Button>
          ) : (
            <span
              aria-hidden
              className="inline-flex items-center gap-1 text-sm text-muted-foreground"
            >
              <ChevronLeftIcon className="size-4" />
              Previous
            </span>
          )}

          <Link
            href="/notes"
            data-note-back-to-list=""
            aria-label="Back to list"
            onClick={beginNavigation}
            className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground"
          >
            Back to list
          </Link>

          {next ? (
            <Button asChild variant="ghost" size="sm" className="-mr-2">
              {isPanel ? (
                <Link
                  href={`/notes/${next.id}`}
                  aria-label={`Next note: ${next.title || "Untitled note"}`}
                  data-note-pager-next=""
                >
                  Next
                  <ChevronRightIcon aria-hidden />
                </Link>
              ) : (
                <a
                  href={`/notes/${next.id}`}
                  aria-label={`Next note: ${next.title || "Untitled note"}`}
                  data-note-pager-next=""
                  onClick={beginNavigation}
                >
                  Next
                  <ChevronRightIcon aria-hidden />
                </a>
              )}
            </Button>
          ) : (
            <span
              aria-hidden
              className="inline-flex items-center gap-1 text-sm text-muted-foreground"
            >
              Next
              <ChevronRightIcon className="size-4" />
            </span>
          )}
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          {scopeLabel}
        </p>
      </nav>
    );
  }

  const actionsMenu = (
    <NoteDetailActionsMenu
      userId={userId}
      note={current}
      notebooks={notebooks}
      shareActive={shareActive}
      shareExpiresAt={shareExpiresAt}
      copied={copied}
      copiedText={copiedText}
      busy={busy}
      propertiesBusy={propertiesBusy}
      propertiesField={propertiesField}
      showViewSwitcher={!isPanel}
      focusMode={isPanel ? undefined : focusMode}
      onToggleFocusMode={isPanel ? undefined : toggleFocusMode}
      onTogglePin={() => void togglePin()}
      onEdit={editNote}
      onCopy={() => void copyMarkdown()}
      onCopyText={() => void copyPlainText()}
      onDownload={downloadMarkdown}
      onDownloadArchive={() => void downloadArchive()}
      onDownloadHtml={() => void downloadHtml()}
      onPrint={printNote}
      onDelete={() => void deleteNote()}
      onRestoreDraft={restoreRevisionToDraft}
      onOpenProperties={openProperties}
      onOpenContents={openToc}
      onOpenFind={openFind}
      onPropertiesChange={updateProperties}
      onRestored={handleRestored}
    />
  );

  const content = (
    <>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {checklistUndo && (
        <div
          role="status"
          data-note-checklist-undo=""
          className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
        >
          <span className="flex-1">Checklist updated.</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={propertiesBusy}
            onClick={() => void undoChecklist()}
          >
            Undo
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setChecklistUndo(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      <article
        data-note-detail-article=""
        data-note-focus-mode={isReader ? "" : undefined}
        className={cn(
          "surface-shadow rounded-2xl border bg-card/95 backdrop-blur-sm",
          isPanel ? "p-5 sm:p-6" : "p-6 sm:p-10",
          isReader && "rounded-none border-0 bg-transparent p-0 shadow-none backdrop-blur-none",
        )}
      >
        {!isReader && <div className="flex flex-wrap items-center gap-2">
          {activeNotebookName && (
            <Badge variant="outline" className="rounded-full">
              <BookOpenIcon className="size-3" aria-hidden />
              {activeNotebookName}
            </Badge>
          )}
          {current.pinned && (
            <Badge variant="secondary" className="rounded-full">
              <PinIcon className="size-3" aria-hidden />
              Pinned
            </Badge>
          )}
          <TaskPropertyBadges
            tags={current.tags}
            className="max-w-full"
            interactive={!busy && !propertiesBusy}
            onSelect={openBadgeField}
          />
          {visibleTags(current.tags).map((tag) => (
            <Badge key={tag} variant="outline" className="rounded-full">
              #{tag}
            </Badge>
          ))}
        </div>}

        {!isReader && editableKind && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {!isNoteComplete(properties) && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy || propertiesBusy}
                data-note-quick-done=""
                onClick={markDone}
              >
                <CheckIcon aria-hidden />
                Mark done
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || propertiesBusy}
              data-note-quick-reschedule=""
              onClick={() =>
                openProperties(properties.kind === "reminder" ? "remind" : "due")
              }
            >
              <CalendarIcon aria-hidden />
              Reschedule
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || propertiesBusy}
              data-note-quick-snooze=""
              onClick={snoozeOneDay}
            >
              <ClockIcon aria-hidden />
              Snooze 1 day
            </Button>
            {calendarEvent && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-note-add-calendar=""
                onClick={addToCalendar}
              >
                <CalendarIcon aria-hidden />
                Add to calendar
              </Button>
            )}
          </div>
        )}

        {!isReader && statsEligible && taskStats && (
          <div
            data-task-stats=""
            className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
          >
            <span className="font-medium text-foreground">
              Current streak: {taskStats.currentStreak} day
              {taskStats.currentStreak === 1 ? "" : "s"}
            </span>
            <span>Longest: {taskStats.longestStreak}</span>
            <span>This week: {taskStats.completionsThisWeek}</span>
            <span>Completed: {taskStats.total}</span>
            {taskStats.lastCompletedAt && (
              <span>Last: {formatRelativeDate(taskStats.lastCompletedAt)}</span>
            )}
          </div>
        )}

        {!isReader && properties.recurrence && upcoming && (
          <div
            data-recurrence-exceptions=""
            className="mt-3 grid gap-3 rounded-lg border border-border bg-muted/30 p-3"
          >
            <div>
              <p className="text-xs font-medium text-foreground">
                Next occurrence: {formatTemporalLabel(upcoming.value)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Skip or move only this occurrence; the repeat rule stays unchanged.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy || propertiesBusy}
                data-detail-skip-occurrence=""
                onClick={skipNextOccurrence}
              >
                Skip this occurrence
              </Button>
              {(properties.skippedOccurrences.length > 0 ||
                properties.movedOccurrences.length > 0) && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy || propertiesBusy}
                  data-detail-clear-exceptions=""
                  onClick={() =>
                    updateProperties({
                      tags: writeKindPropertyTags(currentRef.current.tags, {
                        skipOccurrences: [],
                        moveOccurrences: [],
                      }),
                    })
                  }
                >
                  Clear exceptions
                </Button>
              )}
            </div>
            <div className="max-w-xs">
              <DateTimeField
                label="Move next occurrence"
                id="detail-move-occurrence"
                value={resolvedMoveTarget}
                disabled={busy || propertiesBusy}
                onChange={setMoveTarget}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="justify-self-start"
              disabled={
                busy ||
                propertiesBusy ||
                resolvedMoveTarget === upcoming.value
              }
              data-detail-move-occurrence=""
              onClick={moveNextOccurrence}
            >
              Move this occurrence
            </Button>
          </div>
        )}

        <h1
          className={cn(
            "break-words font-sans font-bold tracking-tight",
            isPanel ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl",
            isReader ? "mb-8 mt-0" : "mt-5",
          )}
        >
          {current.title}
        </h1>

        {!isReader && (
          <>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="size-3.5" aria-hidden />
                {words} word{words === 1 ? "" : "s"} · {readingMinutes} min read
              </span>
              <span
                className="inline-flex items-center gap-1.5"
                suppressHydrationWarning
                data-note-date=""
              >
                <CalendarIcon className="size-3.5" aria-hidden />
                Created {formatRelativeDate(current.createdAt)}
                <span className="sr-only">
                  {" "}
                  ({formatExactDate(current.createdAt)})
                </span>
              </span>
              <span
                className="inline-flex items-center gap-1.5"
                suppressHydrationWarning
                data-note-date=""
              >
                <CalendarIcon className="size-3.5" aria-hidden />
                Updated {formatRelativeDate(current.updatedAt)}
                <span className="sr-only">
                  {" "}
                  ({formatExactDate(current.updatedAt)})
                </span>
              </span>
            </div>

            <div className="my-8 h-px bg-border" />
          </>
        )}

        {previewContent.trim() ? (
          <MarkdownPreview
            content={previewContent}
            className="max-w-none text-base"
            highlight={tool === "find" ? normalizedFind : ""}
            checklist={checklist}
            wikiLinks={wikiLinks}
            wikiLinksSoft={isPanel}
          />
        ) : imageIds.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">No content yet.</p>
        ) : null}
      </article>

    </>
  );

  const detailExtras = (
    <>
      {!isReader && (
        <div className={cn("grid gap-4", !isPanel && "sm:grid-cols-2")}>
          {renderReferenceSection(related, "Related notes", "related")}
          {renderReferenceSection(backlinks, "Backlinks", "backlinks")}
        </div>
      )}

      {!isReader && renderPager()}

      {!isPanel && !isReader && (
        <p className="mt-5 text-center text-xs text-muted-foreground">
          Use Edit to refine this note in the editor drawer. Press / to find in
          this note.
        </p>
      )}
    </>
  );

  const imageLightbox = (
    <ImageLightbox
      images={lightboxImages}
      index={lightboxIndex}
      onIndexChange={setLightboxIndex}
    />
  );

  if (isPanel) {
    const panelTocId = "note-panel-contents-heading";
    return (
      <div
        ref={rootRef}
        data-note-detail-view="panel"
        className="px-4 pb-10 pt-3 sm:px-6"
      >
        <header className="sticky top-0 z-10 mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-card/95 px-1 pb-3 backdrop-blur-sm">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {current.title || "Untitled note"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close note"
              title="Close note"
              data-note-detail-panel-close=""
              onClick={closePanel}
            >
              <XIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Contents"
              aria-expanded={tool === "toc"}
              title="Contents"
              onClick={(event) =>
                tool === "toc"
                  ? closeTool(tocReturnRef.current)
                  : openToc(event.currentTarget)
              }
            >
              <ListIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Find in note"
              aria-expanded={tool === "find"}
              title="Find in note"
              onClick={(event) =>
                tool === "find"
                  ? closeTool(findReturnRef.current)
                  : openFind(event.currentTarget)
              }
            >
              <SearchIcon aria-hidden />
            </Button>
            <Button asChild variant="ghost" size="icon">
              <a
                href={`/notes/${current.id}`}
                aria-label="Open full page"
                title="Open full page"
                data-note-detail-panel-full=""
              >
                <Maximize2Icon aria-hidden />
              </a>
            </Button>
            {actionsMenu}
          </div>
        </header>

        {tool === "toc" &&
          renderToc(
            "sticky top-[4.25rem] z-10 mb-4 max-h-48",
            panelTocId,
          )}
        {tool === "find" &&
          renderFind("sticky top-[4.25rem] z-10 mb-4")}

        <div
          ref={contentRef}
          data-note-detail-content=""
          className={cn(
            "grid min-w-0 gap-4",
            hasPanelRail && "sm:grid-cols-[minmax(0,1fr)_7.5rem]",
          )}
        >
          <div className="min-w-0">{content}</div>
          {hasPanelRail && (
            <aside aria-label="Note media" className="min-w-0">
              <div className="sm:sticky sm:top-[4.75rem]">
                {renderNoteImages(true)}
              </div>
            </aside>
          )}
          <div
            className={cn("min-w-0", hasPanelRail && "sm:col-span-2")}
          >
            {detailExtras}
          </div>
        </div>
        {imageLightbox}
      </div>
    );
  }

  const pageTocId = "note-page-contents-heading";

  return (
    <main id="main-content" className="notes-paper min-h-dvh">
      <div
        data-note-reading-progress=""
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5"
      >
        <div
          className="h-full bg-surface-accent transition-[width] duration-75 motion-reduce:transition-none"
          style={{ width: `${readingProgress * 100}%` }}
        />
      </div>

      {isReader && (
        <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
          <ThemeToggle />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-note-exit-focus=""
            aria-label="Exit focus mode"
            onClick={toggleFocusMode}
          >
            <Minimize2Icon aria-hidden />
            Exit focus
          </Button>
        </div>
      )}

      <div
        ref={rootRef}
        data-note-detail-view="page"
        data-note-focus-mode={isReader ? "" : undefined}
        className={cn(
          "mx-auto w-full px-6 pb-24 pt-8 focus:outline-none",
          isReader ? "max-w-3xl pt-12" : "max-w-6xl",
        )}
        tabIndex={-1}
      >
        {!isReader && (
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Button asChild variant="ghost" size="sm" className="-ml-3">
              <Link href="/notes" onClick={beginNavigation}>
                <ArrowLeftIcon aria-hidden />
                Back to notes
              </Link>
            </Button>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <ThemeToggle />
              {actionsMenu}
            </div>
          </header>
        )}

        {tool === "find" && renderFind("sticky top-4 z-20 mb-4")}
        {!isReader &&
          tool === "toc" &&
          renderToc("sticky top-4 z-20 mb-4 max-h-64 lg:hidden", pageTocId)}

        {isReader ? (
          <div ref={contentRef} className="min-w-0">
            {content}
            {renderNoteImages(false)}
          </div>
        ) : (
          <div
            className={cn(
              "grid min-w-0 gap-6",
              hasPageRail &&
                "lg:grid-cols-[minmax(0,1fr)_16rem] xl:grid-cols-[minmax(0,1fr)_20rem]",
            )}
          >
            <div ref={contentRef} data-note-detail-content="" className="min-w-0">
              {content}
            </div>

            {hasPageRail && (
              <aside
                aria-label="Note media, snooze history, and contents"
                className="min-w-0"
              >
                <div className="grid gap-4 lg:sticky lg:top-6">
                  {renderNoteImages(false)}
                  {renderSnoozeHistory()}
                  {toc.length > 0 &&
                    renderToc(
                      "hidden max-h-[70vh] lg:block",
                      `${pageTocId}-desktop`,
                    )}
                </div>
              </aside>
            )}

            <div className={cn("min-w-0", hasPageRail && "lg:col-span-2")}>
              {detailExtras}
            </div>
          </div>
        )}
      </div>
      {imageLightbox}
    </main>
  );
}
