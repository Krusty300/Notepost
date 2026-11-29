"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEventHandler,
  type PointerEventHandler,
} from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpenIcon,
  CalendarIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  CopyIcon,
  HistoryIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  Share2Icon,
  TagsIcon,
  Trash2Icon,
  Undo2Icon,
  XIcon,
} from "lucide-react";

import { AppearanceControls } from "@/components/appearance-controls";
import { CommandPalette } from "@/components/command-palette";
import { FilterMenu } from "@/components/filter-menu";
import { MarkdownPreview } from "@/components/markdown-preview";
import {
  NoteEditorControls,
  type EditorMode,
} from "@/components/note-editor-controls";
import { NoteImageThumb } from "@/components/note-image-thumb";
import { NoteActionsTrigger } from "@/components/note-actions-trigger";
import { NoteHistory } from "@/components/note-history";
import { NoteBulkSelect } from "@/components/note-bulk-select";
import { NoteCardActions } from "@/components/note-card-actions";
import {
  NoteTitleLink,
  type NotePreviewLinkHandlers,
} from "@/components/note-title-link";
import { NotePreview } from "@/components/note-preview";
import { NotePropertiesPanel } from "@/components/note-properties-panel";
import { NoteTagBadges } from "@/components/note-tag-badges";
import { NotesActionsMenu } from "@/components/notes-actions-menu";
import { OpenNoteButton } from "@/components/open-note-button";
import { LinkDialog } from "@/components/link-dialog";
import { ShareNote } from "@/components/share-note";
import { ShortcutsHelp } from "@/components/shortcuts-help";
import { TagPicker } from "@/components/tag-picker";
import {
  RECURRENCE_OPTIONS,
  SNOOZE_OPTIONS,
  STATUS_OPTIONS,
  PRIORITY_OPTIONS,
} from "@/components/task-form-popover";
import { TaskPropertyBadges } from "@/components/task-property-badges";
import { ViewSwitcher } from "@/components/view-switcher";
import {
  BoardView,
  CalendarView,
  TableView,
  type NoteFieldPatch,
} from "@/components/workspace-views";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { DateField, TimeField } from "@/components/ui/date-time-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { signOut } from "@/lib/auth-client";
import {
  FIXED_RECURRENCES,
  NOTE_KINDS,
  NOTE_KIND_LABELS,
  advanceRecurrence,
  effectiveRemindAt,
  formatTemporalLabel,
  isCompletedTask,
  isNoteComplete,
  isReminderNote,
  isReservedPropertyTag,
  isTaskNote,
  localDateTimeValue,
  noteKindTag,
  notePropertySummary,
  readNoteProperties,
  resolveNoteKind,
  visibleTags,
  writeKindPropertyTags,
  writePropertyTags,
  type NoteKind,
  type NotePropertyPatch,
  type Priority,
  type Recurrence,
  type SnoozeDuration,
  type TaskStatus,
} from "@/lib/note-properties";
import {
  bulkNotesResponseSchema,
  noteResponseSchema,
  notesPageResponseSchema,
  readApiError,
  readApiJson,
  shareResponseSchema,
} from "@/lib/api-response";
import { beginMutation, endMutation } from "@/lib/mutations";
import {
  OVERLAY_SELECTOR,
  hasShortcutBlockingOverlay,
} from "@/lib/overlay-guards";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  extractImageIds,
  findImageReferenceSpans,
  getImageAlt,
  imageUrl,
  removeImageSpans,
  restoreImageSpans,
  setImageAlt,
  stripImageReferences,
  type ImageReferenceSpan,
  type NoteImageMeta,
} from "@/lib/images-shared";
import {
  NOTE_DELETED_EVENT,
  NOTE_OPEN_DRAFT_EVENT,
  NOTE_UPDATED_EVENT,
  readEventDetail,
} from "@/lib/note-events";
import {
  MAX_NOTE_CONTENT_LENGTH,
  NOTES_DRAFT_KEY,
  UNORGANIZED_NOTEBOOK,
  countWords,
  formatExactDate,
  formatRelativeDate,
  notebookFilterValue,
  type BulkAction,
  type Note,
  type NoteRevision,
  type NoteSort,
  type Notebook,
  type Tag,
} from "@/lib/notes-shared";
import { MAX_TAGS_PER_NOTE, tagKey } from "@/lib/tag-manager";
import {
  NOTE_TEMPLATES,
  SLASH_COMMANDS,
  applyTemplateToForm,
  filterSlashCommands,
  findSlashQuery,
  formatLines,
  formatSelection,
  getTemplate,
  replaceSlashToken,
  type SlashQuery,
} from "@/lib/templates";
import { cn } from "@/lib/utils";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import {
  filterViewNotes,
  groupReminderAgenda,
  groupViewNotes,
  sortViewNotes,
} from "@/lib/view-filters";
import {
  VIEW_SORT_LABELS,
  VIEW_SORTS,
  createDefaultViewState,
  requestViewSwitcherSave,
  useWorkspaceView,
  type ViewFilters,
  type ViewKind,
  type ViewSort,
} from "@/lib/view-store";
type NotesAppProps = {
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
  };
  initialNotes: Note[];
  initialTags: string[];
  initialNotebooks: Notebook[];
  initialTagDirectory: Tag[];
  initialNextCursor: string | null;
};

type FormState = {
  title: string;
  content: string;
  tags: string;
  propertyTags: string[];
  notebookId: string | null;
};

type StagedImageRemoval = {
  id: string;
  spans: ImageReferenceSpan[];
};

type Draft = FormState & {
  editingId: string | null;
  updatedAt?: string | null;
  stagedImageRemovals?: StagedImageRemoval[];
};

type RecoveredDraftState =
  | { kind: "recovered" }
  | { kind: "changed"; note: Note }
  | { kind: "deleted" };

function parseStagedImageRemovals(value: unknown): StagedImageRemoval[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is StagedImageRemoval => {
      if (!item || typeof item !== "object") return false;
      const candidate = item as Partial<StagedImageRemoval>;
      return (
        typeof candidate.id === "string" &&
        Array.isArray(candidate.spans) &&
        candidate.spans.every(
          (span) =>
            span &&
            typeof span.start === "number" &&
            Number.isFinite(span.start) &&
            typeof span.text === "string",
        )
      );
    })
    .slice(0, 20);
}

type Toast = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

type SelectedNoteSnapshot = {
  note: Note;
  index: number;
};

type FetchPageOptions = {
  cursor?: string | null;
  append?: boolean;
  signal?: AbortSignal;
};

const DELETE_DELAY_MS = 6000;
const TOAST_DURATION_MS = 5500;
const SEARCH_DEBOUNCE_MS = 300;
const INITIAL_QUERY_KEY = "pinned|0|||";
const GRID_XS_BREAKPOINT = 520;
const GRID_MD_BREAKPOINT = 768;
const GRID_XL_BREAKPOINT = 1280;
const VIRTUAL_OVERSCAN_ROWS = 3;
// 24rem card + a 1rem row gutter. The virtualizer measures each row after mount,
// but a close estimate keeps the first paint steady while cards hydrate.
const NOTE_ROW_ESTIMATE = 400;

const FORMAT_SHORTCUTS: Record<string, string> = {
  bold: "Control+B Meta+B",
  italic: "Control+I Meta+I",
  link: "Control+K Meta+K",
};

const FORMAT_ACTIONS = [
  {
    id: "bold",
    label: "Bold",
    text: "B",
    textClass: "font-bold",
    before: "**",
    after: "**",
    placeholder: "bold text",
  },
  {
    id: "italic",
    label: "Italic",
    text: "I",
    textClass: "italic",
    before: "_",
    after: "_",
    placeholder: "italic text",
  },
  {
    id: "code",
    label: "Inline code",
    text: "Code",
    textClass: "font-mono",
    before: "`",
    after: "`",
    placeholder: "code",
  },
  {
    id: "link",
    label: "Link",
    text: "Link",
    textClass: "",
    before: "[",
    after: "](https://)",
    placeholder: "label",
  },
  {
    id: "list",
    label: "Bulleted list",
    text: "List",
    textClass: "",
    prefix: "- ",
  },
  {
    id: "numbered",
    label: "Numbered list",
    text: "1.",
    textClass: "",
    prefix: "1. ",
  },
  {
    id: "task",
    label: "Task list",
    text: "Task",
    textClass: "",
    prefix: "- [ ] ",
  },
  {
    id: "quote",
    label: "Quote",
    text: "Quote",
    textClass: "",
    prefix: "> ",
  },
  {
    id: "heading",
    label: "Heading",
    text: "H2",
    textClass: "font-semibold",
    prefix: "## ",
  },
] as const;

function getGridColumns() {
  if (typeof window === "undefined") return 2;
  if (window.innerWidth >= GRID_XL_BREAKPOINT) return 4;
  if (window.innerWidth >= GRID_MD_BREAKPOINT) return 3;
  if (window.innerWidth >= GRID_XS_BREAKPOINT) return 2;
  return 1;
}

function subscribeToViewport(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", onStoreChange);
  return () => window.removeEventListener("resize", onStoreChange);
}

function subscribeToMount() {
  return () => {};
}

function getMountedSnapshot() {
  return true;
}

function getServerMountedSnapshot() {
  return false;
}

const emptyForm: FormState = {
  title: "",
  content: "",
  tags: "",
  propertyTags: [],
  notebookId: null,
};

const INLINE_RECURRENCE_OPTIONS = RECURRENCE_OPTIONS.filter(
  (option) => option.value !== "custom",
);

const BULK_KIND_OPTIONS = NOTE_KINDS.map((kind) => ({
  value: kind,
  label: NOTE_KIND_LABELS[kind],
}));

const VIEW_API_SORTS: Record<ViewSort, NoteSort> = {
  pinned: "pinned",
  updated: "updated",
  created: "created",
  title: "title",
  due: "updated",
  priority: "updated",
  status: "updated",
  notebook: "updated",
  tags: "updated",
};

const SORT_COMBOBOX_OPTIONS = VIEW_SORTS.map((option) => ({
  value: option,
  label: VIEW_SORT_LABELS[option],
}));

function parseTags(value: string) {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((tag) => tag.trim().replace(/^#+/, "").trim())
        .filter(Boolean),
    ),
  ).slice(0, 10);
}

function splitNoteTags(tags: string[]) {
  return {
    tags: visibleTags(tags),
    propertyTags: writePropertyTags(
      tags.filter(isReservedPropertyTag),
      {},
    ),
  };
}

function mergeFormTags(form: FormState) {
  const withKind = writePropertyTags(form.propertyTags, {
    kind: resolveNoteKind(form.propertyTags),
  });
  const seen = new Set(withKind.map(tagKey));
  const tags = [...withKind];

  for (const tag of parseTags(form.tags)) {
    if (isReservedPropertyTag(tag) || seen.has(tagKey(tag))) continue;
    seen.add(tagKey(tag));
    tags.push(tag);
    if (tags.length === 10) break;
  }

  return tags;
}

function sortNotes(notes: Note[], mode: NoteSort) {
  const sorted = [...notes];

  switch (mode) {
    case "updated":
      return sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    case "created":
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "title":
      return sorted.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
      );
    case "pinned":
    default:
      return sorted.sort(
        (a, b) =>
          Number(b.pinned) - Number(a.pinned) ||
          b.updatedAt.localeCompare(a.updatedAt),
      );
  }
}

function mergeNotes(current: Note[], incoming: Note[], mode: NoteSort) {
  const byId = new Map(current.map((note) => [note.id, note]));
  for (const note of incoming) {
    byId.set(note.id, note);
  }
  return sortNotes(Array.from(byId.values()), mode);
}

function restoreSnapshots(
  current: Note[],
  snapshots: SelectedNoteSnapshot[],
  mode: NoteSort,
) {
  const existing = new Set(current.map((note) => note.id));
  const restored = [...current];

  for (const { note, index } of [...snapshots].sort(
    (a, b) => a.index - b.index,
  )) {
    if (!existing.has(note.id)) {
      restored.splice(Math.min(index, restored.length), 0, note);
      existing.add(note.id);
    }
  }

  return sortNotes(restored, mode);
}

export function NotesApp({
  user,
  initialNotes,
  initialTags,
  initialNotebooks,
  initialTagDirectory,
  initialNextCursor,
}: NotesAppProps) {
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [availableTags, setAvailableTags] = useState<string[]>(initialTags);
  const [notebooks, setNotebooks] = useState<Notebook[]>(initialNotebooks);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingNote = editingId
    ? (notes.find((note) => note.id === editingId) ?? null)
    : null;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [editorMode, setEditorMode] = useState<EditorMode>("write");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedActionsId, setExpandedActionsId] = useState<string | null>(
    null,
  );
  const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
  const [actionsAutoFocus, setActionsAutoFocus] = useState(false);
  const actionsMenuId = useId();
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [previewNoteId, setPreviewNoteId] = useState<string | null>(null);
  const [previewAnchor, setPreviewAnchor] = useState<HTMLElement | null>(null);
  const [previewAutoFocus, setPreviewAutoFocus] = useState(false);
  const [previewFromCalendar, setPreviewFromCalendar] = useState(false);
  const [previewOpenedByFocus, setPreviewOpenedByFocus] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkTag, setBulkTag] = useState("");
  const [bulkKind, setBulkKind] = useState<NoteKind | "">("");
  const [bulkNotebook, setBulkNotebook] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftSaved, setDraftSaved] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [stagedImageRemovals, setStagedImageRemovals] = useState<
    StagedImageRemoval[]
  >([]);
  const [imageDragActive, setImageDragActive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const actionsMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const shortcutsReturnFocusRef = useRef<HTMLElement | null>(null);
  const [slashQuery, setSlashQuery] = useState<SlashQuery | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const slashQueryKeyRef = useRef<string | null>(null);
  const [linkDialog, setLinkDialog] = useState<{
    label: string;
    start: number;
    end: number;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareActive, setShareActive] = useState(false);
  const [shareExpiresAt, setShareExpiresAt] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [draftBaseUpdatedAt, setDraftBaseUpdatedAt] = useState<string | null>(
    null,
  );
  const [recoveredDraft, setRecoveredDraft] =
    useState<RecoveredDraftState | null>(null);
  const [gridScrollMargin, setGridScrollMargin] = useState(0);
  const gridColumns = useSyncExternalStore(
    subscribeToViewport,
    getGridColumns,
    getGridColumns,
  );
  const gridReady = useSyncExternalStore(
    subscribeToMount,
    getMountedSnapshot,
    getServerMountedSnapshot,
  );
  const viewport = useVisualViewport();
  const keyboardInset = Math.max(
    0,
    viewport.layoutHeight - (viewport.offsetTop + viewport.height),
  );
  const workspaceView = useWorkspaceView(user.id);
  const viewState = workspaceView.state;
  const setWorkspaceViewKind = workspaceView.setKind;
  const setViewState = workspaceView.setViewState;

  const updateViewFilters = useCallback(
    (updater: (filters: ViewFilters) => ViewFilters) => {
      setViewState((current) => ({
        ...current,
        filters: updater(current.filters),
      }));
    },
    [setViewState],
  );

  const search = viewState.filters.query;
  const activeTags = viewState.filters.tags;
  const activeNotebook = viewState.filters.notebooks[0] ?? "";
  const sort = VIEW_API_SORTS[viewState.sort];
  const visibleAvailableTags = useMemo(
    () => availableTags.filter((tag) => !isReservedPropertyTag(tag)),
    [availableTags],
  );

  // Directory tags are the suggestions for the editor and bulk tag fields.
  // Note tags are merged in so a newly used tag appears before a page reload.
  const pickerTags = useMemo(
    () =>
      Array.from(
        new Set([
          ...initialTagDirectory.map((tag) => tag.name),
          ...visibleAvailableTags,
        ]),
      ).sort((left, right) => left.localeCompare(right)),
    [initialTagDirectory, visibleAvailableTags],
  );

  const setSearch = useCallback(
    (value: string) =>
      updateViewFilters((filters) => ({ ...filters, query: value })),
    [updateViewFilters],
  );

  const setActiveTags = useCallback(
    (
      next:
        | string[]
        | ((current: string[]) => string[]),
    ) =>
      updateViewFilters((filters) => ({
        ...filters,
        tags: typeof next === "function" ? next(filters.tags) : next,
      })),
    [updateViewFilters],
  );

  const setActiveNotebook = useCallback(
    (next: string | ((current: string) => string)) =>
      updateViewFilters((filters) => {
        const current = filters.notebooks[0] ?? "";
        const value = typeof next === "function" ? next(current) : next;
        return {
          ...filters,
          notebooks: value ? [value] : [],
        };
      }),
    [updateViewFilters],
  );

  const setViewSort = useCallback(
    (value: ViewSort) =>
      setViewState((current) => ({ ...current, sort: value })),
    [setViewState],
  );

  useBodyScrollLock(drawerOpen);

  const previewNote = useMemo(
    () => notes.find((note) => note.id === previewNoteId) ?? null,
    [notes, previewNoteId],
  );
  const actionsNote = useMemo(
    () => notes.find((note) => note.id === expandedActionsId) ?? null,
    [notes, expandedActionsId],
  );

  const searchRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const editorRef = useRef<HTMLElement>(null);
  const editorErrorRef = useRef<HTMLDivElement>(null);
  const editorShareButtonRef = useRef<HTMLButtonElement>(null);
  const editorHistoryButtonRef = useRef<HTMLButtonElement>(null);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const deleteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const bulkDeleteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastQueueRef = useRef<Toast[]>([]);
  const toastStateRef = useRef<Toast | null>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const toastActionRef = useRef<HTMLButtonElement>(null);
  const toastReturnFocusRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const previewOpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressPreviewFocusRef = useRef(false);
  const suppressPreviewFocusTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const actionsTriggerRef = useRef<HTMLElement | null>(null);
  const requestIdRef = useRef(0);
  const draftRestoreGenerationRef = useRef(0);
  const mutationVersionRef = useRef(0);
  const pinRequestsRef = useRef(new Map<string, number>());
  const hasMounted = useRef(false);
  const previousViewKindRef = useRef(viewState.kind);
  const slashListId = useId();
  const taskGroupId = useId();
  const agendaGroupId = useId();
  const [agendaTick, setAgendaTick] = useState(0);

  // Refresh urgency labels as time passes, without recomputing on every render.
  useEffect(() => {
    const timer = setInterval(() => setAgendaTick((tick) => tick + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const clearDraft = useCallback(() => {
    try {
      localStorage.removeItem(NOTES_DRAFT_KEY);
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }, []);

  const hideToast = useCallback(() => {
    if (toastRef.current?.contains(document.activeElement)) {
      const target = toastReturnFocusRef.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    }
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    toastStateRef.current = null;
    setToast(null);
  }, []);

  const dismissToast = hideToast;

  const showToast = useCallback(
    (next: Toast) => {
      // Never replace an Undo affordance with a quieter confirmation. Queue
      // the second message until the reversible action is resolved.
      if (toastStateRef.current?.actionLabel) {
        toastQueueRef.current.push(next);
        return;
      }

      if (toastTimer.current) clearTimeout(toastTimer.current);

      toastReturnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      toastStateRef.current = next;
      setToast(next);
      toastTimer.current = setTimeout(
        hideToast,
        next.actionLabel ? DELETE_DELAY_MS : TOAST_DURATION_MS,
      );
    },
    [hideToast],
  );

  useEffect(() => {
    if (toast !== null) return;
    const next = toastQueueRef.current.shift();
    if (!next) return;
    const frame = requestAnimationFrame(() => showToast(next));
    return () => cancelAnimationFrame(frame);
  }, [toast, showToast]);

  useEffect(() => {
    if (toast?.actionLabel) {
      toastActionRef.current?.focus({ preventScroll: true });
    }
  }, [toast]);

  const clearPreviewTimers = useCallback(() => {
    if (previewOpenTimer.current) clearTimeout(previewOpenTimer.current);
    if (previewCloseTimer.current) clearTimeout(previewCloseTimer.current);
    previewOpenTimer.current = null;
    previewCloseTimer.current = null;
  }, []);

  const suppressPreviewFocus = useCallback(() => {
    if (suppressPreviewFocusTimer.current) {
      clearTimeout(suppressPreviewFocusTimer.current);
    }
    suppressPreviewFocusRef.current = true;
    suppressPreviewFocusTimer.current = setTimeout(() => {
      suppressPreviewFocusTimer.current = null;
      suppressPreviewFocusRef.current = false;
    }, 0);
  }, []);

  const clearSuppressPreviewFocusTimer = useCallback(() => {
    if (suppressPreviewFocusTimer.current) {
      clearTimeout(suppressPreviewFocusTimer.current);
    }
    suppressPreviewFocusTimer.current = null;
    suppressPreviewFocusRef.current = false;
  }, []);

  const closePreview = useCallback(() => {
    clearPreviewTimers();
    // A focus-trapped preview restores focus to its title link on unmount.
    // Suppress that focus burst so dismissal cannot immediately reopen it.
    suppressPreviewFocus();
    setPreviewNoteId(null);
    setPreviewAnchor(null);
    setPreviewAutoFocus(false);
    setPreviewFromCalendar(false);
    setPreviewOpenedByFocus(false);
  }, [clearPreviewTimers, suppressPreviewFocus]);

  const openPreview = useCallback(
    (note: Note, anchor: HTMLElement, autoFocus = false) => {
      clearPreviewTimers();
      if (drawerOpen || suppressPreviewFocusRef.current) return;
      setPreviewAnchor(anchor);
      setPreviewNoteId(note.id);
      setPreviewAutoFocus(autoFocus);
      setPreviewFromCalendar(Boolean(anchor.closest("[data-view-calendar]")));
      setPreviewOpenedByFocus(true);
    },
    [clearPreviewTimers, drawerOpen],
  );

  const schedulePreviewOpen = useCallback(
    (note: Note, anchor: HTMLElement) => {
      clearPreviewTimers();
      if (drawerOpen || suppressPreviewFocusRef.current) return;
      previewOpenTimer.current = setTimeout(() => {
        previewOpenTimer.current = null;
        setPreviewAnchor(anchor);
        setPreviewNoteId(note.id);
        setPreviewAutoFocus(false);
        setPreviewFromCalendar(Boolean(anchor.closest("[data-view-calendar]")));
        setPreviewOpenedByFocus(false);
      }, 300);
    },
    [clearPreviewTimers, drawerOpen],
  );

  const cancelPreviewClose = useCallback(() => {
    if (previewCloseTimer.current) {
      clearTimeout(previewCloseTimer.current);
      previewCloseTimer.current = null;
    }
  }, []);

  const schedulePreviewClose = useCallback(() => {
    if (previewOpenTimer.current) {
      clearTimeout(previewOpenTimer.current);
      previewOpenTimer.current = null;
    }
    if (previewCloseTimer.current) clearTimeout(previewCloseTimer.current);
    previewCloseTimer.current = setTimeout(() => {
      previewCloseTimer.current = null;
      setPreviewNoteId(null);
      setPreviewAnchor(null);
      setPreviewAutoFocus(false);
      setPreviewFromCalendar(false);
      setPreviewOpenedByFocus(false);
    }, 140);
  }, []);

  const returnFocusToPreview = useCallback(() => {
    suppressPreviewFocus();
    previewAnchor?.focus({ preventScroll: true });
  }, [previewAnchor, suppressPreviewFocus]);

  // Shared by the note card and every workspace view so title links open the
  // same hover/focus preview no matter how the notes are presented.
  const previewLinkHandlers: NotePreviewLinkHandlers = useMemo(
    () => ({
      onHover: (note, anchor) => schedulePreviewOpen(note, anchor),
      onFocus: (note, anchor) =>
        openPreview(note, anchor, anchor.matches(":focus-visible")),
      onClose: schedulePreviewClose,
      onNavigate: closePreview,
    }),
    [closePreview, openPreview, schedulePreviewClose, schedulePreviewOpen],
  );

  const closeActions = useCallback(() => {
    setExpandedActionsId(null);
    setActionsAnchor(null);
    setActionsAutoFocus(false);
  }, []);

  const showActions = useCallback(
    (note: Note, anchor: HTMLElement, autoFocus = false) => {
      if (drawerOpen) return;
      closePreview();
      actionsTriggerRef.current = anchor;
      setActionsAnchor(anchor);
      setExpandedActionsId(note.id);
      setActionsAutoFocus(autoFocus);
    },
    [closePreview, drawerOpen],
  );

  const toggleActions = useCallback(
    (note: Note, anchor: HTMLElement) => {
      if (drawerOpen) return;
      if (expandedActionsId === note.id) {
        closeActions();
        anchor.focus({ preventScroll: true });
        return;
      }
      showActions(note, anchor, true);
    },
    [closeActions, drawerOpen, expandedActionsId, showActions],
  );

  const returnFocusToActions = useCallback(() => {
    const trigger = actionsTriggerRef.current;
    if (trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
      return;
    }
    const noteId = actionsNote?.id;
    const liveTrigger = noteId
      ? document.querySelector<HTMLElement>(
          `[data-note-actions-trigger][data-note-id="${noteId}"]`,
        )
      : null;
    const target = liveTrigger ?? actionsAnchor;
    if (target instanceof HTMLElement && target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }, [actionsAnchor, actionsNote]);

  useEffect(() => {
    if (previousViewKindRef.current === viewState.kind) return;
    previousViewKindRef.current = viewState.kind;
    closePreview();
    closeActions();
  }, [closeActions, closePreview, viewState.kind]);

  const openDrawer = useCallback(() => {
    closePreview();
    closeActions();
    setForm((current) => {
      if (
        editingId ||
        current.title ||
        current.content ||
        current.tags ||
        current.propertyTags.length > 0
      ) {
        return current;
      }
      return {
        ...current,
        notebookId:
          activeNotebook && activeNotebook !== UNORGANIZED_NOTEBOOK
            ? activeNotebook
            : null,
      };
    });
    setDrawerOpen(true);

    // On touch devices, avoid popping up the keyboard just from opening the drawer.
    if (window.matchMedia?.("(pointer: fine)").matches) {
      requestAnimationFrame(() =>
        titleRef.current?.focus({ preventScroll: true }),
      );
    }
  }, [activeNotebook, closeActions, closePreview, editingId]);

  const openNoteKind = useCallback(
    (kind: NoteKind = "note") => {
      if (kind === "note") {
        openDrawer();
        return;
      }

      closePreview();
      closeActions();
      setEditingId(null);
      setDraftBaseUpdatedAt(null);
      setRecoveredDraft(null);
      setStagedImageRemovals([]);
      setForm({
        ...emptyForm,
        propertyTags: [noteKindTag(kind)],
        notebookId:
          activeNotebook && activeNotebook !== UNORGANIZED_NOTEBOOK
            ? activeNotebook
            : null,
      });
      openDrawer();
    },
    [activeNotebook, closeActions, closePreview, openDrawer],
  );

  const closeDrawer = useCallback(() => {
    slashQueryKeyRef.current = null;
    setSlashQuery(null);
    setSlashIndex(0);
    setDrawerOpen(false);
    drawerToggleRef.current?.focus();
  }, []);

  const markDraftDirty = useCallback(() => setDraftSaved(false), []);

  // Keep editor errors in the modal's tab order instead of leaving them in a
  // page-level banner behind the drawer.
  useEffect(() => {
    if (drawerOpen && error) editorErrorRef.current?.focus();
  }, [drawerOpen, error]);

  const handleDrawerTouchStart = useCallback((event: React.TouchEvent) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
  }, []);

  const handleDrawerTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      const start = touchStartYRef.current;
      touchStartYRef.current = null;
      const end = event.changedTouches[0]?.clientY;

      if (start !== null && typeof end === "number" && end - start > 60) {
        closeDrawer();
      }
    },
    [closeDrawer],
  );

  // Restore an in-progress note after a refresh or a panel Edit handoff.
  const restoreDraft = useCallback(() => {
    const generation = ++draftRestoreGenerationRef.current;
    let restored: Draft | null = null;

    try {
      const raw = localStorage.getItem(NOTES_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Draft>;
        if (
          typeof parsed.title === "string" &&
          typeof parsed.content === "string" &&
          typeof parsed.tags === "string"
        ) {
          const draftTags = parseTags(parsed.tags);
          restored = {
            title: parsed.title,
            content: parsed.content,
            tags: draftTags.filter((tag) => !isReservedPropertyTag(tag)).join(", "),
            propertyTags: Array.isArray(parsed.propertyTags)
              ? parsed.propertyTags
                  .filter(
                    (tag): tag is string =>
                      typeof tag === "string" && isReservedPropertyTag(tag),
                  )
                  .slice(0, 10)
              : draftTags.filter(isReservedPropertyTag),
            editingId:
              typeof parsed.editingId === "string" ? parsed.editingId : null,
            notebookId:
              typeof parsed.notebookId === "string" ? parsed.notebookId : null,
            stagedImageRemovals: parseStagedImageRemovals(
              parsed.stagedImageRemovals,
            ),
            updatedAt:
              typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
          };
        }
      }
    } catch {
      clearDraft();
    }

    void (async () => {
      if (generation !== draftRestoreGenerationRef.current) return;

      if (restored) {
        setForm({
          title: restored.title,
          content: restored.content,
          tags: restored.tags,
          propertyTags: restored.propertyTags,
          notebookId: restored.notebookId,
        });
        setEditingId(restored.editingId);
        setStagedImageRemovals(restored.stagedImageRemovals ?? []);
        setDraftBaseUpdatedAt(restored.updatedAt ?? null);
        setDrawerOpen(true);
        setDraftSaved(true);
        setRecoveredDraft({ kind: "recovered" });

        // Verify the note before letting autosave treat the draft as current.
        if (restored.editingId) {
          try {
            const response = await fetch(`/api/notes/${restored.editingId}`);
            if (generation !== draftRestoreGenerationRef.current) return;
            if (response.status === 404) {
              setEditingId(null);
              setDraftBaseUpdatedAt(null);
              setRecoveredDraft({ kind: "deleted" });
            } else if (response.ok) {
              const note = await readApiJson(
                response,
                noteResponseSchema,
                "Could not verify the restored note.",
              );
              setNotes((current) =>
                current.some((item) => item.id === note.id)
                  ? current.map((item) => (item.id === note.id ? note : item))
                  : [note, ...current],
              );
              if (note.updatedAt !== restored.updatedAt) {
                setRecoveredDraft({ kind: "changed", note });
              }
            }
          } catch {
            // The draft is still restored; we just cannot verify the source.
          }
        }
      }
      if (generation === draftRestoreGenerationRef.current) {
        setDraftReady(true);
      }
    })();
  }, [clearDraft]);

  useEffect(() => {
    restoreDraft();
  }, [restoreDraft]);

  // Autosave the active form so drafts survive a refresh.
  useEffect(() => {
    if (!draftReady) return;

    const timeout = setTimeout(() => {
      const hasContent = Boolean(
        form.title.trim() ||
          form.content.trim() ||
          form.tags.trim() ||
          form.propertyTags.length > 0,
      );

      try {
        if (hasContent) {
          const draft: Draft = {
            ...form,
            editingId,
            updatedAt: draftBaseUpdatedAt,
            stagedImageRemovals,
          };
          localStorage.setItem(NOTES_DRAFT_KEY, JSON.stringify(draft));
        } else {
          localStorage.removeItem(NOTES_DRAFT_KEY);
        }
      } catch {
        // Storage can be unavailable in private browsing.
      }

      setDraftSaved(true);
    }, 300);

    return () => clearTimeout(timeout);
  }, [form, editingId, draftReady, draftBaseUpdatedAt, stagedImageRemovals]);

  useEffect(() => {
    return () => {
      // Do not cancel pending deletes on unmount: navigating away during the
      // undo window would leave "deleted" notes behind on the server.
      if (toastTimer.current) clearTimeout(toastTimer.current);
      clearPreviewTimers();
      clearSuppressPreviewFocusTimer();
    };
  }, [clearPreviewTimers, clearSuppressPreviewFocusTimer]);

  const effectiveTags = useMemo(
    () => activeTags.filter((tag) => visibleAvailableTags.includes(tag)),
    [activeTags, visibleAvailableTags],
  );
  const tagsKey = effectiveTags.join(",");
  const tagFilterLabel = effectiveTags.map((tag) => `#${tag}`).join(" + ");
  const notebooksById = useMemo(
    () => new Map(notebooks.map((notebook) => [notebook.id, notebook])),
    [notebooks],
  );
  const editorNotebookOptions = useMemo(
    () => [
      { value: "", label: "Unorganized" },
      ...notebooks.map((notebook) => ({
        value: notebook.id,
        label: notebook.name,
      })),
    ],
    [notebooks],
  );
  const bulkNotebookOptions = useMemo(
    () => [
      { value: UNORGANIZED_NOTEBOOK, label: "Unorganized" },
      ...notebooks.map((notebook) => ({
        value: notebook.id,
        label: notebook.name,
      })),
    ],
    [notebooks],
  );
  const activeNotebookFilter = notebooksById.has(activeNotebook)
    ? activeNotebook
    : activeNotebook === UNORGANIZED_NOTEBOOK
      ? UNORGANIZED_NOTEBOOK
      : "";
  const activeNotebookLabel =
    activeNotebookFilter === UNORGANIZED_NOTEBOOK
      ? "Unorganized"
      : notebooksById.get(activeNotebookFilter)?.name ?? "";
  const hasFilters = Boolean(
    debouncedSearch ||
      pinnedOnly ||
      tagsKey ||
      activeNotebookFilter ||
      viewState.filters.statuses.length > 0 ||
      viewState.filters.priorities.length > 0 ||
      Boolean(viewState.filters.range?.from || viewState.filters.range?.to),
  );
  const hiddenCompletedCount =
    viewState.kind === "tasks" && !viewState.filters.includeCompleted
      ? notes.filter(
          (note) =>
            isTaskNote(note.tags) &&
            isCompletedTask(readNoteProperties(note.tags)),
        ).length
      : 0;
  const slashOptions = useMemo(
    () => (slashQuery ? filterSlashCommands(slashQuery.query) : []),
    [slashQuery],
  );

  const viewNoteKind: NoteKind | null =
    viewState.kind === "tasks"
      ? "task"
      : viewState.kind === "reminders"
        ? "reminder"
        : null;
  const visibleNotes = useMemo(() => {
    const base = pinnedOnly
      ? notes.filter((note) => note.pinned)
      : notes;
    return sortViewNotes(
      filterViewNotes(base, viewState.filters, {
        hideCompleted: viewState.kind === "tasks",
        kind: viewNoteKind ?? undefined,
      }),
      viewState.sort,
    );
  }, [
    notes,
    pinnedOnly,
    viewNoteKind,
    viewState.filters,
    viewState.kind,
    viewState.sort,
  ]);
  const taskNotes = useMemo(
    () => visibleNotes.filter((note) => isTaskNote(note.tags)),
    [visibleNotes],
  );
  const reminderNotes = useMemo(
    () => visibleNotes.filter((note) => isReminderNote(note.tags)),
    [visibleNotes],
  );
  // Bulk selection follows what the active view actually renders. Kind-specific
  // views expose only their own notes, and the calendar exposes scheduled notes.
  const selectableNotes = useMemo(() => {
    switch (viewState.kind) {
      case "tasks":
      case "board":
        return taskNotes;
      case "reminders":
        return reminderNotes;
      case "calendar":
        return visibleNotes.filter((note) => {
          const properties = readNoteProperties(note.tags);
          return Boolean(
            properties.kind === "reminder"
              ? effectiveRemindAt(properties)
              : properties.due?.value,
          );
        });
      default:
        return visibleNotes;
    }
  }, [reminderNotes, taskNotes, viewState.kind, visibleNotes]);
  const reminderAgenda = useMemo(() => {
    void agendaTick;
    return groupReminderAgenda(reminderNotes);
  }, [agendaTick, reminderNotes]);
  const taskGroups = useMemo(
    () => groupViewNotes(taskNotes, viewState.groupBy, notebooks),
    [notebooks, taskNotes, viewState.groupBy],
  );
  const rowCount = Math.ceil(visibleNotes.length / gridColumns);
  const noteRowEstimate =
    viewState.density === "dense"
      ? Math.round(NOTE_ROW_ESTIMATE * 0.75)
      : NOTE_ROW_ESTIMATE;

  const virtualizer = useWindowVirtualizer<HTMLDivElement>({
    count: rowCount,
    enabled: gridReady && rowCount > 0,
    overscan: VIRTUAL_OVERSCAN_ROWS,
    scrollMargin: gridScrollMargin,
    estimateSize: () => noteRowEstimate,
    getItemKey: (index) => visibleNotes[index * gridColumns]?.id ?? index,
  });

  const updateGridScrollMargin = useCallback(() => {
    const node = gridRef.current;
    if (!node) return;
    const top = node.getBoundingClientRect().top + window.scrollY;
    setGridScrollMargin((current) =>
      Math.abs(current - top) > 1 ? top : current,
    );
  }, []);

  useLayoutEffect(() => {
    if (!gridReady) return;

    updateGridScrollMargin();
    const parent = gridRef.current?.parentElement;
    const observer =
      parent && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateGridScrollMargin)
        : null;

    if (parent) observer?.observe(parent);
    window.addEventListener("resize", updateGridScrollMargin);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateGridScrollMargin);
    };
  }, [gridReady, updateGridScrollMargin, rowCount, selectedIds.length]);

  const clearFilters = useCallback(() => {
    setDebouncedSearch("");
    updateViewFilters(() => createDefaultViewState().filters);
    setPinnedOnly(false);
  }, [updateViewFilters]);

  const selectWorkspaceView = useCallback(
    (kind: ViewKind) => {
      closePreview();
      closeActions();
      setWorkspaceViewKind(kind);
    },
    [closeActions, closePreview, setWorkspaceViewKind],
  );

  useEffect(() => {
    const timeout = setTimeout(
      () => setDebouncedSearch(search.trim()),
      SEARCH_DEBOUNCE_MS,
    );

    return () => clearTimeout(timeout);
  }, [search]);

  const fetchNotesPage = useCallback(
    async ({ cursor = null, append = false, signal }: FetchPageOptions = {}) => {
      const requestId = ++requestIdRef.current;
      const versionAtStart = mutationVersionRef.current;

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        q: debouncedSearch,
        sort,
      });
      if (tagsKey) params.set("tags", tagsKey);
      if (activeNotebookFilter) params.set("notebook", activeNotebookFilter);
      if (pinnedOnly) params.set("pinned", "true");
      if (cursor) params.set("cursor", cursor);

      try {
        const response = await fetch(`/api/notes?${params.toString()}`, {
          signal,
        });

        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Could not load notes."),
          );
        }

        const data = await readApiJson(
          response,
          notesPageResponseSchema,
          "Could not load notes.",
        );
        if (
          requestId !== requestIdRef.current ||
          versionAtStart !== mutationVersionRef.current
        ) {
          // A local edit happened while this page was loading; its optimistic
          // state is newer than the server snapshot in this response.
          return;
        }

        setNotes((current) =>
          append
            ? mergeNotes(current, data.notes, sort)
            : sortNotes(data.notes, sort),
        );
        setNextCursor(data.nextCursor);
        setAvailableTags(data.tags);
        setNotebooks(data.notebooks);
        setActiveTags((current) => {
          const next = current.filter((tag) => data.tags.includes(tag));
          return next.length === current.length ? current : next;
        });
        if (!append) {
          const loadedIds = new Set(data.notes.map((note) => note.id));
          setSelectedIds((current) => current.filter((id) => loadedIds.has(id)));
        }
      } catch (err) {
        if (signal?.aborted || requestId !== requestIdRef.current) return;
        setError(err instanceof Error ? err.message : "Could not load notes.");
      } finally {
        if (requestId === requestIdRef.current) {
          if (append) setLoadingMore(false);
          else setLoading(false);
        }
      }
    },
    [
      activeNotebookFilter,
      debouncedSearch,
      pinnedOnly,
      setActiveTags,
      sort,
      tagsKey,
    ],
  );

  useEffect(() => {
    const queryKey = `${sort}|${pinnedOnly ? "1" : "0"}|${tagsKey}|${debouncedSearch}|${activeNotebookFilter}`;

    if (!hasMounted.current) {
      hasMounted.current = true;
      if (queryKey === INITIAL_QUERY_KEY) return;
    }

    const controller = new AbortController();
    void fetchNotesPage({ signal: controller.signal });

    return () => controller.abort();
  }, [
    activeNotebookFilter,
    debouncedSearch,
    fetchNotesPage,
    pinnedOnly,
    sort,
    tagsKey,
  ]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loading || loadingMore) return;
    void fetchNotesPage({ cursor: nextCursor, append: true });
  }, [fetchNotesPage, loading, loadingMore, nextCursor]);

  const deleteStagedImages = useCallback(
    async (savedNoteId?: string) => {
      const ids = Array.from(
        new Set(stagedImageRemovals.map((removal) => removal.id)),
      );
      if (ids.length === 0) return;

      const noteId = savedNoteId ?? editingId;
      let failed = 0;
      for (const id of ids) {
        try {
          const response = await fetch(`/api/images/${id}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(noteId ? { noteId } : {}),
          });
          if (!response.ok) failed += 1;
        } catch {
          failed += 1;
        }
      }

      if (failed > 0) {
        showToast({
          message: "Note saved, but some removed images could not be unlinked.",
        });
      }
    },
    [editingId, showToast, stagedImageRemovals],
  );

  const persistNote = useCallback(async () => {
    if (saving) return;

    if (!form.title.trim()) {
      setError("A title is required.");
      titleRef.current?.focus();
      return;
    }

    const tags = mergeFormTags(form);
    const mutationId = beginMutation(editingId ? "update note" : "create note");
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        editingId ? `/api/notes/${editingId}` : "/api/notes",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: form.title,
            content: form.content,
            tags,
            notebookId: form.notebookId,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(await readApiError(response, "Could not save the note."));
      }

      const saved = await readApiJson(
        response,
        noteResponseSchema,
        "Could not save the note.",
      );
      mutationVersionRef.current += 1;

      setNotes((current) =>
        sortNotes(
          editingId
            ? current.map((note) => (note.id === editingId ? saved : note))
            : [saved, ...current],
          sort,
        ),
      );
      setAvailableTags((current) =>
        Array.from(new Set([...current, ...visibleTags(tags)])).sort(),
      );
      const previousNotebookId = editingId
        ? notes.find((note) => note.id === editingId)?.notebookId ?? null
        : null;
      setNotebooks((current) =>
        current.map((notebook) => {
          const change =
            Number(saved.notebookId === notebook.id) -
            Number(previousNotebookId === notebook.id);
          return change === 0
            ? notebook
            : { ...notebook, noteCount: Math.max(0, notebook.noteCount + change) };
        }),
      );
      if (
        activeNotebookFilter &&
        notebookFilterValue(saved.notebookId) !== activeNotebookFilter
      ) {
        void fetchNotesPage();
      }
      await deleteStagedImages(saved.id);
      draftRestoreGenerationRef.current += 1;
      setForm(emptyForm);
      setEditingId(null);
      setDraftBaseUpdatedAt(null);
      setRecoveredDraft(null);
      setStagedImageRemovals([]);
      setEditorMode("write");
      clearDraft();
      setDraftSaved(true);
      closeDrawer();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the note.");
    } finally {
      endMutation(mutationId);
      setSaving(false);
    }
  }, [
    activeNotebookFilter,
    clearDraft,
    closeDrawer,
    deleteStagedImages,
    editingId,
    fetchNotesPage,
    form,
    notes,
    saving,
    sort,
  ]);

  const insertIntoContent = useCallback(
    (text: string) => {
      const textarea = contentRef.current;
      const value = form.content;
      const start = textarea?.selectionStart ?? value.length;
      const end = textarea?.selectionEnd ?? value.length;
      const before = value.slice(0, start);
      const after = value.slice(end);
      const leading = before && !before.endsWith("\n") ? "\n" : "";
      const trailing = after && !after.startsWith("\n") ? "\n\n" : "\n";
      const next = `${before}${leading}${text}${trailing}${after}`;
      const caret = before.length + leading.length + text.length + trailing.length;

      markDraftDirty();
      setForm((current) => ({ ...current, content: next }));

      requestAnimationFrame(() => {
        textarea?.focus();
        textarea?.setSelectionRange(caret, caret);
      });
    },
    [form.content, markDraftDirty],
  );

  const updateSlashQuery = useCallback((value: string, caret: number) => {
    const next = findSlashQuery(value, caret);
    const nextKey = next ? `${next.start}:${next.end}:${next.query}` : null;
    // Caret/selection events fire for navigation keys too. Only reset the
    // highlighted command when the token itself changes, so ArrowDown still
    // moves through the menu.
    if (nextKey === slashQueryKeyRef.current) return;
    slashQueryKeyRef.current = nextKey;
    setSlashQuery(next);
    setSlashIndex(0);
  }, []);

  const applyTemplate = useCallback(
    (templateId: string) => {
      const template = getTemplate(templateId);
      if (!template) return;

      const next = applyTemplateToForm(form, template);
      markDraftDirty();
      setForm((current) => ({ ...current, ...next }));
      setEditorMode("write");
      openDrawer();

      requestAnimationFrame(() => {
        const textarea = contentRef.current;
        textarea?.focus({ preventScroll: true });
        textarea?.setSelectionRange(next.content.length, next.content.length);
      });

      showToast({ message: `${template.label} template inserted.` });
    },
    [form, markDraftDirty, openDrawer, showToast],
  );

  const applySlashCommand = useCallback(
    (commandId: string) => {
      const command = SLASH_COMMANDS.find((item) => item.id === commandId);
      if (!command) return;

      if (!slashQuery) {
        slashQueryKeyRef.current = null;
        setSlashQuery(null);
        return;
      }

      const { content, caret } = replaceSlashToken(
        form.content,
        slashQuery,
        command.snippet,
      );

      markDraftDirty();
      setForm((current) => ({ ...current, content }));
      slashQueryKeyRef.current = null;
      setSlashQuery(null);
      setSlashIndex(0);

      requestAnimationFrame(() => {
        const textarea = contentRef.current;
        textarea?.focus({ preventScroll: true });
        textarea?.setSelectionRange(caret, caret);
      });
    },
    [form.content, markDraftDirty, slashQuery],
  );

  const applyFormat = useCallback(
    (before: string, after: string, placeholder: string) => {
      const textarea = contentRef.current;
      if (!textarea) return;

      // Read the live textarea value instead of the React state snapshot. A
      // shortcut can arrive before the latest onChange has re-rendered, and
      // formatting the stale snapshot would wrap the previous text.
      const result = formatSelection(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        before,
        after,
        placeholder,
      );

      markDraftDirty();
      setForm((current) => ({ ...current, content: result.content }));
      requestAnimationFrame(() => {
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
      });
    },
    [markDraftDirty],
  );

  const openLinkDialog = useCallback(() => {
    const textarea = contentRef.current;
    if (!textarea) return;

    const content = textarea.value;
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? start;
    setLinkDialog({ label: content.slice(start, end), start, end });
  }, []);

  const insertLink = useCallback(
    (label: string, url: string) => {
      if (!linkDialog) return;

      const text = label.replace(/]/g, "\\]");
      const markdown = `[${text}](${url})`;
      const current = contentRef.current?.value ?? form.content;
      const content = `${current.slice(0, linkDialog.start)}${markdown}${current.slice(linkDialog.end)}`;
      const selectionStart = linkDialog.start + 1;

      markDraftDirty();
      setForm((current) => ({ ...current, content }));
      setLinkDialog(null);

      requestAnimationFrame(() => {
        const textarea = contentRef.current;
        textarea?.focus({ preventScroll: true });
        textarea?.setSelectionRange(
          selectionStart,
          selectionStart + text.length,
        );
      });
    },
    [form.content, linkDialog, markDraftDirty],
  );

  const applyLineFormat = useCallback(
    (prefix: string) => {
      const textarea = contentRef.current;
      if (!textarea) return;

      const result = formatLines(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        prefix,
      );

      markDraftDirty();
      setForm((current) => ({ ...current, content: result.content }));
      requestAnimationFrame(() => {
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
      });
    },
    [markDraftDirty],
  );

  const handleFormatAction = useCallback(
    (action: (typeof FORMAT_ACTIONS)[number]) => {
      if ("prefix" in action) {
        applyLineFormat(action.prefix);
        return;
      }

      applyFormat(action.before, action.after, action.placeholder);
    },
    [applyFormat, applyLineFormat],
  );

  const uploadImageFiles = useCallback(
    async (files: File[]) => {
      const candidates = files.filter((file) => ALLOWED_IMAGE_TYPES.has(file.type));

      if (candidates.length === 0) {
        showToast({ message: "Choose a PNG, JPEG, WebP, GIF, or AVIF image." });
        return;
      }

      setUploadingImage(true);
      const markdown: string[] = [];

      try {
        for (const file of candidates) {
          if (file.size > MAX_IMAGE_BYTES) {
            showToast({ message: `${file.name} is larger than 5 MB.` });
            continue;
          }

          const payload = new FormData();
          payload.append("file", file);

          try {
            const response = await fetch("/api/images", {
              method: "POST",
              body: payload,
            });
            const data = (await response.json().catch(() => ({}))) as
              | NoteImageMeta
              | { error?: string };

            if (!response.ok) {
              throw new Error(
                "error" in data ? data.error : `Could not upload ${file.name}.`,
              );
            }

            const image = data as NoteImageMeta;
            markdown.push(`![image](${image.url})`);
          } catch (err) {
            showToast({
              message: err instanceof Error ? err.message : `Could not upload ${file.name}.`,
            });
          }
        }

        if (markdown.length > 0) insertIntoContent(markdown.join("\n"));
      } finally {
        setUploadingImage(false);
      }
    },
    [insertIntoContent, showToast],
  );

  const removeEditorImage = useCallback(
    (id: string) => {
      const spans = findImageReferenceSpans(form.content, id);
      if (spans.length === 0) return;

      setError(null);
      setForm((current) => ({
        ...current,
        content: removeImageSpans(current.content, spans),
      }));
      setStagedImageRemovals((current) => [...current, { id, spans }]);
      markDraftDirty();
      showToast({ message: "Image reference will be removed when you save." });
    },
    [form.content, markDraftDirty, showToast],
  );

  const undoImageRemovals = useCallback(() => {
    if (stagedImageRemovals.length === 0) return;

    setForm((current) => {
      let content = current.content;
      for (const removal of [...stagedImageRemovals].reverse()) {
        content = restoreImageSpans(content, removal.spans);
      }
      return { ...current, content };
    });
    setStagedImageRemovals([]);
    markDraftDirty();
    showToast({ message: "Image removals undone." });
  }, [markDraftDirty, showToast, stagedImageRemovals]);

  const changeImageAlt = useCallback(
    (id: string, alt: string) => {
      setForm((current) => ({
        ...current,
        content: setImageAlt(current.content, id, alt),
      }));
      markDraftDirty();
    },
    [markDraftDirty],
  );

  const handleImageDrop = useCallback(
    (event: React.DragEvent<HTMLTextAreaElement>) => {
      event.preventDefault();
      setImageDragActive(false);
      const files = Array.from(event.dataTransfer.files);
      if (files.length > 0) void uploadImageFiles(files);
    },
    [uploadImageFiles],
  );

  const handleImagePaste = useCallback(
    (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const files = Array.from(event.clipboardData.files);
      if (files.length === 0) return;

      event.preventDefault();
      void uploadImageFiles(files);
    },
    [uploadImageFiles],
  );

  const startEditing = useCallback(
    (note: Note) => {
      const split = splitNoteTags(note.tags);
      draftRestoreGenerationRef.current += 1;
      setEditingId(note.id);
      setDraftBaseUpdatedAt(note.updatedAt);
      setRecoveredDraft(null);
      setStagedImageRemovals([]);
      setEditorMode("write");
      setForm({
        title: note.title,
        content: note.content,
        tags: split.tags.join(", "),
        propertyTags: split.propertyTags,
        notebookId: note.notebookId,
      });
      setDraftSaved(false);
      openDrawer();
    },
    [openDrawer],
  );

  const discardDraft = useCallback(() => {
    draftRestoreGenerationRef.current += 1;
    setError(null);
    setEditingId(null);
    setForm(emptyForm);
    setDraftBaseUpdatedAt(null);
    setRecoveredDraft(null);
    setStagedImageRemovals([]);
    setEditorMode("write");
    clearDraft();
    setDraftSaved(true);
    closeDrawer();
  }, [clearDraft, closeDrawer]);

  // The intercepted panel mutates notes while this workspace stays mounted.
  // Patch the local list instead of refetching so filters and scroll stay put.
  const handlePanelNoteUpdated = useCallback(
    (event: Event) => {
      const saved = readEventDetail<Note>(event);
      if (!saved) return;

      setNotes((current) =>
        current.some((note) => note.id === saved.id)
          ? sortNotes(
              current.map((note) => (note.id === saved.id ? saved : note)),
              sort,
            )
          : current,
      );
      setAvailableTags((current) =>
        Array.from(new Set([...current, ...visibleTags(saved.tags)])).sort(),
      );
    },
    [sort],
  );

  const handlePanelNoteDeleted = useCallback(
    (event: Event) => {
      const id = readEventDetail<string>(event);
      if (!id) return;

      setNotes((current) => current.filter((note) => note.id !== id));
      setSelectedIds((current) => current.filter((selected) => selected !== id));
      if (editingId === id) discardDraft();
    },
    [discardDraft, editingId],
  );

  useEffect(() => {
    window.addEventListener(NOTE_UPDATED_EVENT, handlePanelNoteUpdated);
    window.addEventListener(NOTE_DELETED_EVENT, handlePanelNoteDeleted);
    window.addEventListener(NOTE_OPEN_DRAFT_EVENT, restoreDraft);

    return () => {
      window.removeEventListener(NOTE_UPDATED_EVENT, handlePanelNoteUpdated);
      window.removeEventListener(NOTE_DELETED_EVENT, handlePanelNoteDeleted);
      window.removeEventListener(NOTE_OPEN_DRAFT_EVENT, restoreDraft);
    };
  }, [handlePanelNoteDeleted, handlePanelNoteUpdated, restoreDraft]);

  const togglePin = useCallback(
    async (note: Note) => {
      setError(null);
      const nextPinned = !note.pinned;
      const optimistic: Note = { ...note, pinned: nextPinned };
      const requestNumber = (pinRequestsRef.current.get(note.id) ?? 0) + 1;
      const mutationId = beginMutation("toggle pin");
      pinRequestsRef.current.set(note.id, requestNumber);
      mutationVersionRef.current += 1;

      setNotes((current) =>
        sortNotes(
          current.map((item) => (item.id === note.id ? optimistic : item)),
          sort,
        ),
      );

      try {
        const response = await fetch(`/api/notes/${note.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pinned: nextPinned }),
        });

        if (!response.ok) throw new Error("Could not update the note.");

        const saved = await readApiJson(
          response,
          noteResponseSchema,
          "Could not update the note.",
        );
        if (pinRequestsRef.current.get(note.id) !== requestNumber) return;
        mutationVersionRef.current += 1;
        setNotes((current) =>
          sortNotes(
            current.map((item) => (item.id === note.id ? saved : item)),
            sort,
          ),
        );
      } catch {
        if (pinRequestsRef.current.get(note.id) !== requestNumber) return;
        mutationVersionRef.current += 1;
        setNotes((current) =>
          sortNotes(
            current.map((item) => (item.id === note.id ? note : item)),
            sort,
          ),
        );
        setError("Could not update the note. Your change was reverted.");
      } finally {
        endMutation(mutationId);
      }
    },
    [sort],
  );

  const updateTaskProperty = useCallback(
    async (note: Note, patch: NotePropertyPatch) => {
      const nextTags = writePropertyTags(note.tags, patch);
      const unchanged =
        nextTags.length === note.tags.length &&
        nextTags.every((tag, index) => tag === note.tags[index]);
      if (unchanged) return;

      const mutationId = beginMutation("update task");
      mutationVersionRef.current += 1;
      setNotes((current) =>
        current.map((item) =>
          item.id === note.id ? { ...item, tags: nextTags } : item,
        ),
      );

      try {
        const response = await fetch(`/api/notes/${note.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tags: nextTags }),
        });

        if (!response.ok) throw new Error("Could not update the task.");

        const saved = await readApiJson(
          response,
          noteResponseSchema,
          "Could not update the task.",
        );
        mutationVersionRef.current += 1;
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? saved : item)),
        );
        setAvailableTags((current) =>
          Array.from(new Set([...current, ...visibleTags(saved.tags)])).sort(),
        );
      } catch {
        mutationVersionRef.current += 1;
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? note : item)),
        );
        setError("Could not update the task. Your change was reverted.");
      } finally {
        endMutation(mutationId);
      }
    },
    [],
  );

  const updateNoteFields = useCallback(
    async (note: Note, patch: NoteFieldPatch) => {
      const unchanged =
        (!("notebookId" in patch) || note.notebookId === patch.notebookId) &&
        (!("tags" in patch) ||
          (note.tags.length === patch.tags?.length &&
            note.tags.every((tag, index) => tag === patch.tags?.[index])));
      if (unchanged) return;

      const optimistic: Note = {
        ...note,
        ...("notebookId" in patch ? { notebookId: patch.notebookId } : {}),
        ...("tags" in patch && patch.tags ? { tags: patch.tags } : {}),
      };
      const mutationId = beginMutation("update note fields");
      mutationVersionRef.current += 1;
      setNotes((current) =>
        current.map((item) => (item.id === note.id ? optimistic : item)),
      );

      try {
        const response = await fetch(`/api/notes/${note.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!response.ok) throw new Error("Could not update the note.");

        const saved = await readApiJson(
          response,
          noteResponseSchema,
          "Could not update the note.",
        );
        mutationVersionRef.current += 1;
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? saved : item)),
        );
        setAvailableTags((current) =>
          Array.from(new Set([...current, ...visibleTags(saved.tags)])).sort(),
        );
        if ("notebookId" in patch && activeNotebookFilter) {
          void fetchNotesPage();
        }
      } catch {
        mutationVersionRef.current += 1;
        setNotes((current) =>
          current.map((item) => (item.id === note.id ? note : item)),
        );
        setError("Could not update the note. Your change was reverted.");
      } finally {
        endMutation(mutationId);
      }
    },
    [activeNotebookFilter, fetchNotesPage],
  );

  const completeReminder = useCallback(
    (note: Note, checked: boolean) => {
      const properties = readNoteProperties(note.tags);
      const patch: NotePropertyPatch = {
        completedAt: checked ? localDateTimeValue() : null,
        snooze: checked ? null : properties.snooze,
      };

      if (checked && properties.recurrence) {
        const next = advanceRecurrence(properties);
        if (next) {
          patch.remindAt = next;
          showToast({
            message: `Done for now · next ${formatTemporalLabel(next)}`,
            actionLabel: "Undo",
            onAction: () => {
              void updateTaskProperty(note, {
                remindAt: properties.remindAt,
                recurrence: properties.recurrence,
                snooze: properties.snooze,
                completedAt: properties.completedAt,
              });
            },
          });
        }
      }

      void updateTaskProperty(note, patch);
    },
    [showToast, updateTaskProperty],
  );

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selected) => selected !== id)
        : [...current, id],
    );
  }, []);

  const selectAllVisible = useCallback(() => {
    const visibleIds = selectableNotes.map((note) => note.id);
    const allSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedIds.includes(id));

    setSelectedIds((current) =>
      allSelected
        ? []
        : Array.from(new Set([...current, ...visibleIds])),
    );
  }, [selectableNotes, selectedIds]);

  // Keep selection when only the presentation changes (view, sort, grouping),
  // but drop it when the underlying result set changes so bulk actions cannot
  // silently target notes the user can no longer see.
  const selectionFilterKey = JSON.stringify({
    query: debouncedSearch,
    tags: tagsKey,
    notebooks: viewState.filters.notebooks,
    notebook: activeNotebookFilter,
    pinned: pinnedOnly,
    statuses: viewState.filters.statuses,
    priorities: viewState.filters.priorities,
    range: viewState.filters.range,
    includeCompleted: viewState.filters.includeCompleted,
  });
  const selectionFilterKeyRef = useRef(selectionFilterKey);
  useEffect(() => {
    if (selectionFilterKeyRef.current === selectionFilterKey) return;
    selectionFilterKeyRef.current = selectionFilterKey;
    setSelectedIds([]);
  }, [selectionFilterKey]);

  const runBulkAction = useCallback(
    async (action: Exclude<BulkAction, "delete">) => {
      if (bulkBusy || selectedIds.length === 0) return;

      const ids = selectedIds;
      const snapshots = notes
        .map((note, index) => ({ note, index }))
        .filter(({ note }) => ids.includes(note.id));

      if (snapshots.length === 0) {
        setSelectedIds([]);
        return;
      }

      const normalizedTag =
        action === "addTag" || action === "removeTag"
          ? parseTags(bulkTag)[0]
          : undefined;
      const targetNotebookId =
        action === "moveToNotebook" ? bulkNotebook : undefined;
      const targetKind = action === "setKind" ? bulkKind : undefined;

      if (
        (action === "addTag" || action === "removeTag") &&
        !normalizedTag
      ) {
        return;
      }

      if (action === "moveToNotebook" && !targetNotebookId) {
        return;
      }

      if (action === "setKind" && !targetKind) {
        return;
      }

      const previousById = new Map(
        snapshots.map(({ note }) => [note.id, note]),
      );
      const mutationId = beginMutation(`bulk ${action}`);
      setBulkBusy(true);
      setError(null);
      mutationVersionRef.current += 1;

      setNotes((current) =>
        sortNotes(
          current.map((note) => {
            if (!ids.includes(note.id)) return note;
            if (action === "pin") return { ...note, pinned: true };
            if (action === "unpin") return { ...note, pinned: false };
            if (action === "addTag" && normalizedTag) {
              return {
                ...note,
                tags: Array.from(new Set([...note.tags, normalizedTag])).slice(0, 10),
              };
            }
            if (action === "removeTag" && normalizedTag) {
              return {
                ...note,
                tags: note.tags.filter((tag) => tag !== normalizedTag),
              };
            }
            if (action === "setKind" && targetKind) {
              return {
                ...note,
                tags: writeKindPropertyTags(
                  note.tags,
                  { kind: targetKind },
                  targetKind,
                  { stripDisallowed: true },
                ),
              };
            }
            if (action === "moveToNotebook") {
              return {
                ...note,
                notebookId:
                  targetNotebookId === UNORGANIZED_NOTEBOOK
                    ? null
                    : targetNotebookId ?? null,
              };
            }
            return note;
          }),
          sort,
        ),
      );

      try {
        const body: {
          ids: string[];
          action: BulkAction;
          tag?: string;
          kind?: NoteKind;
          notebookId?: string | null;
        } = {
          ids,
          action,
        };
        if (normalizedTag) body.tag = normalizedTag;
        if (targetKind) body.kind = targetKind;
        if (action === "moveToNotebook") {
          body.notebookId =
            targetNotebookId === UNORGANIZED_NOTEBOOK
              ? null
              : targetNotebookId ?? null;
        }

        const response = await fetch("/api/notes/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          throw new Error(
            await readApiError(response, "Could not update the selected notes."),
          );
        }

        const data = await readApiJson(
          response,
          bulkNotesResponseSchema,
          "Could not update the selected notes.",
        );
        mutationVersionRef.current += 1;
        setNotes((current) => mergeNotes(current, data.notes, sort));
        setAvailableTags(data.tags);
        setNotebooks(data.notebooks);
        setSelectedIds([]);
        setBulkTag("");
        setBulkKind("");
        setBulkNotebook("");
        if (action === "moveToNotebook" && activeNotebookFilter) {
          void fetchNotesPage();
        }
      } catch (err) {
        mutationVersionRef.current += 1;
        setNotes((current) =>
          sortNotes(
            current.map((note) => previousById.get(note.id) ?? note),
            sort,
          ),
        );
        setError(
          err instanceof Error
            ? err.message
            : "Could not update the selected notes. Changes were reverted.",
        );
      } finally {
        endMutation(mutationId);
        setBulkBusy(false);
      }
    },
    [
      activeNotebookFilter,
      bulkBusy,
      bulkKind,
      bulkNotebook,
      bulkTag,
      fetchNotesPage,
      notes,
      selectedIds,
      sort,
    ],
  );

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;

    const ids = new Set(selectedIds);
    const snapshots: SelectedNoteSnapshot[] = notes
      .map((note, index) => ({ note, index }))
      .filter(({ note }) => ids.has(note.id));

    if (snapshots.length === 0) {
      setSelectedIds([]);
      return;
    }

    const bulkId = `bulk-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const count = snapshots.length;

    mutationVersionRef.current += 1;
    setNotes((current) => current.filter((note) => !ids.has(note.id)));
    setSelectedIds([]);
    setError(null);

    const commitDelete = async () => {
      const mutationId = beginMutation("bulk delete");
      bulkDeleteTimers.current.delete(bulkId);

      try {
        const response = await fetch("/api/notes/bulk", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ids: snapshots.map(({ note }) => note.id),
            action: "delete",
          }),
        });

        if (!response.ok) {
          throw new Error("Could not move the selected notes to trash.");
        }

        const data = await readApiJson(
          response,
          bulkNotesResponseSchema,
          "Could not move the selected notes to trash.",
        );
        setAvailableTags(data.tags);
      } catch {
        mutationVersionRef.current += 1;
        setNotes((current) => restoreSnapshots(current, snapshots, sort));
        setError(
          "Could not move the selected notes to trash. They have been restored.",
        );
      } finally {
        endMutation(mutationId);
      }
    };

    bulkDeleteTimers.current.set(
      bulkId,
      setTimeout(() => void commitDelete(), DELETE_DELAY_MS),
    );

    showToast({
      message: `Moved ${count} note${count === 1 ? "" : "s"} to trash.`,
      actionLabel: "Undo",
      onAction: () => {
        const pending = bulkDeleteTimers.current.get(bulkId);
        if (pending) {
          clearTimeout(pending);
          bulkDeleteTimers.current.delete(bulkId);
        }
        mutationVersionRef.current += 1;
        setNotes((current) => restoreSnapshots(current, snapshots, sort));
        dismissToast();
      },
    });
  }, [dismissToast, notes, selectedIds, showToast, sort]);

  const deleteNote = useCallback(
    (note: Note) => {
      setError(null);
      const index = notes.findIndex((item) => item.id === note.id);
      if (index === -1) return;

      mutationVersionRef.current += 1;
      setNotes((current) => current.filter((item) => item.id !== note.id));
      setSelectedIds((current) => current.filter((id) => id !== note.id));
      if (editingId === note.id) discardDraft();

      const commitDelete = async () => {
        const mutationId = beginMutation("delete note");
        deleteTimers.current.delete(note.id);

        try {
          const response = await fetch(`/api/notes/${note.id}`, {
            method: "DELETE",
          });
          if (!response.ok) throw new Error("Could not move the note to trash.");
        } catch {
          mutationVersionRef.current += 1;
          setNotes((current) => {
            if (current.some((item) => item.id === note.id)) return current;
            const restored = [...current];
            restored.splice(Math.min(index, restored.length), 0, note);
            return sortNotes(restored, sort);
          });
          setError("Could not move the note to trash. It has been restored.");
        } finally {
          endMutation(mutationId);
        }
      };

      deleteTimers.current.set(
        note.id,
        setTimeout(() => void commitDelete(), DELETE_DELAY_MS),
      );

      showToast({
        message: `Moved “${note.title || "Untitled note"}” to trash.`,
        actionLabel: "Undo",
        onAction: () => {
          const pending = deleteTimers.current.get(note.id);
          if (pending) {
            clearTimeout(pending);
            deleteTimers.current.delete(note.id);
          }

          mutationVersionRef.current += 1;
          setNotes((current) => {
            if (current.some((item) => item.id === note.id)) return current;
            const restored = [...current];
            restored.splice(Math.min(index, restored.length), 0, note);
            return sortNotes(restored, sort);
          });
          dismissToast();
        },
      });
    },
    [notes, editingId, discardDraft, sort, showToast, dismissToast],
  );

  const runPendingAction = useCallback(
    async (key: string, action: () => void | Promise<void>) => {
      if (pendingAction) return;
      setPendingAction(key);
      try {
        await action();
      } finally {
        setPendingAction(null);
      }
    },
    [pendingAction],
  );

  const togglePinFromMenu = useCallback(
    async (note: Note) => {
      const wasPinned = note.pinned;
      await runPendingAction("pin", async () => {
        await togglePin(note);
        showToast({ message: wasPinned ? "Note unpinned." : "Note pinned." });
      });
    },
    [runPendingAction, showToast, togglePin],
  );

  const patchFromMenu = useCallback(
    async (note: Note, patch: NotePropertyPatch, message?: string) => {
      await runPendingAction("property", async () => {
        await updateTaskProperty(note, patch);
        if (message) showToast({ message });
      });
    },
    [runPendingAction, showToast, updateTaskProperty],
  );

  const addTagFromMenu = useCallback(
    async (note: Note, tag: string) => {
      const normalized = parseTags(tag)[0];
      if (!normalized || visibleTags(note.tags).includes(normalized)) return;
      if (note.tags.length >= MAX_TAGS_PER_NOTE) {
        showToast({ message: "A note can have at most 10 tags." });
        return;
      }
      const nextTags = Array.from(new Set([...note.tags, normalized])).slice(
        0,
        MAX_TAGS_PER_NOTE,
      );
      await runPendingAction("tag", async () => {
        await updateNoteFields(note, { tags: nextTags });
        showToast({ message: `Added #${normalized}.` });
      });
    },
    [runPendingAction, showToast, updateNoteFields],
  );

  const duplicateNote = useCallback(
    async (note: Note) => {
      await runPendingAction("duplicate", async () => {
        const mutationId = beginMutation("duplicate note");
        try {
          const response = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: `${note.title || "Untitled note"} (copy)`,
              content: note.content,
              tags: note.tags.slice(0, MAX_TAGS_PER_NOTE),
              pinned: false,
              notebookId: note.notebookId,
            }),
          });
          if (!response.ok) throw new Error("Could not duplicate the note.");
          const saved = await readApiJson(
            response,
            noteResponseSchema,
            "Could not duplicate the note.",
          );
          mutationVersionRef.current += 1;
          setNotes((current) => sortNotes([saved, ...current], sort));
          setAvailableTags((current) =>
            Array.from(new Set([...current, ...visibleTags(saved.tags)])).sort(),
          );
          showToast({ message: "Note duplicated." });
        } catch {
          setError("Could not duplicate the note.");
        } finally {
          endMutation(mutationId);
        }
      });
    },
    [runPendingAction, showToast, sort],
  );

  const openEditorShare = useCallback(async () => {
    if (!editingNote) return;
    setShareActive(false);
    setShareExpiresAt(null);
    setShareOpen(true);
    try {
      const response = await fetch(`/api/notes/${editingNote.id}/share`);
      if (!response.ok) return;
      const data = await readApiJson(
        response,
        shareResponseSchema,
        "Could not load sharing settings.",
      );
      setShareActive(data.active);
      setShareExpiresAt(data.expiresAt);
    } catch {
      // Leave the panel usable with its defaults.
    }
  }, [editingNote]);

  const applyRecoveredNote = useCallback(
    (note: Note) => {
      const split = splitNoteTags(note.tags);
      markDraftDirty();
      setNotes((current) =>
        current.map((item) => (item.id === note.id ? note : item)),
      );
      setEditingId(note.id);
      setDraftBaseUpdatedAt(note.updatedAt);
      setStagedImageRemovals([]);
      setForm({
        title: note.title,
        content: note.content,
        tags: split.tags.join(", "),
        propertyTags: split.propertyTags,
        notebookId: note.notebookId,
      });
      setRecoveredDraft(null);
      showToast({ message: "Loaded the saved note." });
    },
    [markDraftDirty, showToast],
  );

  const restoreEditorFromHistory = useCallback(
    (note: Note) => {
      const split = splitNoteTags(note.tags);
      markDraftDirty();
      setNotes((current) =>
        current.map((item) => (item.id === note.id ? note : item)),
      );
      setForm({
        title: note.title,
        content: note.content,
        tags: split.tags.join(", "),
        propertyTags: split.propertyTags,
        notebookId: note.notebookId,
      });
      setDraftBaseUpdatedAt(note.updatedAt);
      setRecoveredDraft(null);
      setHistoryOpen(false);
      showToast({ message: "Restored a previous version." });
    },
    [markDraftDirty, showToast],
  );

  const loadRevisionIntoDraft = useCallback(
    (revision: NoteRevision) => {
      const split = splitNoteTags(revision.tags);
      markDraftDirty();
      setForm({
        title: revision.title,
        content: revision.content,
        tags: split.tags.join(", "),
        propertyTags: split.propertyTags,
        notebookId: editingNote?.notebookId ?? null,
      });
      setDraftBaseUpdatedAt(editingNote?.updatedAt ?? "");
      setRecoveredDraft(null);
      setHistoryOpen(false);
      showToast({
        message: "Loaded the version into your draft. Review before saving.",
      });
    },
    [editingNote?.notebookId, editingNote?.updatedAt, markDraftDirty, showToast],
  );

  const convertNoteKind = useCallback(
    async (note: Note, kind: Exclude<NoteKind, "note">) => {
      const nextTags = writeKindPropertyTags(
        note.tags,
        { kind },
        kind,
        { stripDisallowed: true },
      );
      await runPendingAction("kind", async () => {
        const mutationId = beginMutation(`convert note to ${kind}`);
        mutationVersionRef.current += 1;
        setNotes((current) =>
          current.map((item) =>
            item.id === note.id ? { ...item, tags: nextTags } : item,
          ),
        );
        try {
          const response = await fetch(`/api/notes/${note.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tags: nextTags }),
          });
          if (!response.ok) throw new Error("Could not convert the note.");
          const saved = await readApiJson(
            response,
            noteResponseSchema,
            "Could not convert the note.",
          );
          mutationVersionRef.current += 1;
          setNotes((current) =>
            current.map((item) => (item.id === note.id ? saved : item)),
          );
          showToast({ message: `Converted to ${kind}.` });
        } catch {
          mutationVersionRef.current += 1;
          setNotes((current) =>
            current.map((item) => (item.id === note.id ? note : item)),
          );
          setError("Could not convert the note. Your change was reverted.");
        } finally {
          endMutation(mutationId);
        }
      });
    },
    [runPendingAction, showToast],
  );

  const dismissReminderFromMenu = useCallback(
    async (note: Note) => {
      const properties = readNoteProperties(note.tags);
      await runPendingAction("dismiss", async () => {
        await updateTaskProperty(note, {
          completedAt: localDateTimeValue(),
          snooze: null,
        });
        showToast({
          message: "Reminder dismissed.",
          actionLabel: "Undo",
          onAction: () => {
            void updateTaskProperty(note, {
              completedAt: properties.completedAt,
              snooze: properties.snooze,
            });
          },
        });
      });
    },
    [runPendingAction, showToast, updateTaskProperty],
  );

  const handleSignOut = useCallback(async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  }, [router]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key?.toLowerCase();

      if (!key) return;
      if (hasShortcutBlockingOverlay(document)) return;

      if (modifier && key === "k") {
        event.preventDefault();
        // A header-launched palette returns to More actions; a shortcut-launched
        // palette returns to whatever had focus before it opened.
        paletteReturnFocusRef.current = null;
        setPaletteOpen(true);
        return;
      }

      if (modifier && key === "s") {
        event.preventDefault();
        void persistNote();
        return;
      }

      if (event.key === "Escape" && drawerOpen) {
        event.preventDefault();
        // Closing keeps the draft so collapsing and Escape behave like
        // clicking outside. Use "Discard draft" to clear it explicitly.
        closeDrawer();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen, persistNote, closeDrawer]);

  useEffect(() => {
    if (!drawerOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (editorRef.current?.contains(target)) return;
      if (drawerToggleRef.current?.contains(target)) return;
      if (actionsMenuTriggerRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest(`${OVERLAY_SELECTOR}, [role='status']`)
      ) {
        return;
      }
      closeDrawer();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [drawerOpen, closeDrawer]);

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void persistNote();
  }

  useFocusTrap({
    ref: editorRef,
    active: drawerOpen && !paletteOpen,
  });

  const formHasContent = Boolean(
    form.title || form.content || form.tags || form.propertyTags.length > 0,
  );
  const editorImageIds = useMemo(
    () => extractImageIds(form.content),
    [form.content],
  );
  const wordCount = countWords(form.content);
  const remainingContentChars = MAX_NOTE_CONTENT_LENGTH - form.content.length;
  const nearContentLimit = remainingContentChars <= 250;
  const draftStatusLabel = saving
    ? "Saving note..."
    : draftSaved
      ? formHasContent
        ? "Draft saved locally"
        : "Ready to write"
      : "Saving draft...";
  const searchPending = search !== debouncedSearch;
  const bulkTagName = parseTags(bulkTag)[0] ?? "";
  const emptyTitle =
    viewState.kind === "tasks" && hiddenCompletedCount > 0
      ? "No open tasks"
      : viewState.kind === "tasks" && !hasFilters
        ? "No tasks yet"
        : viewState.kind === "board" && !hasFilters
          ? "No tasks for the board"
          : viewState.kind === "reminders" && !hasFilters
            ? "No reminders yet"
            : debouncedSearch
          ? "No matching notes"
          : activeNotebookFilter
            ? `No notes in ${activeNotebookLabel}`
            : pinnedOnly
              ? "No pinned notes"
              : effectiveTags.length > 0
                ? "Nothing tagged yet"
                : "Your space is ready";
  const emptyDescription =
    viewState.kind === "tasks" && hiddenCompletedCount > 0
      ? `Completed tasks are hidden. Turn on Include completed tasks to see ${
          hiddenCompletedCount === 1
            ? "that task"
            : `all ${hiddenCompletedCount} tasks`
        }.`
      : viewState.kind === "tasks" && !hasFilters
        ? "Choose Task as the Kind in the editor and set a status to see it here."
        : viewState.kind === "board" && !hasFilters
          ? "Choose Task as the Kind in the editor and set a status to see it in a column."
          : viewState.kind === "reminders" && !hasFilters
            ? "Choose Reminder as the Kind in the editor and set a reminder time."
            : debouncedSearch
          ? "Try a different word or clear the search."
          : activeNotebookFilter && effectiveTags.length > 0
            ? `No note in ${activeNotebookLabel} matches all of ${tagFilterLabel}.`
            : activeNotebookFilter && pinnedOnly
              ? `Pin a note in ${activeNotebookLabel} or clear the filters.`
              : activeNotebookFilter
                ? `Move a note into ${activeNotebookLabel} or clear the filter.`
                : pinnedOnly && effectiveTags.length > 0
                  ? `No pinned note matches all of ${tagFilterLabel}.`
                  : pinnedOnly
                    ? "Pin a note or turn off the pinned filter."
                    : effectiveTags.length > 0
                      ? `There are no notes tagged “${tagFilterLabel}”.`
                      : "Capture a thought, then pin and tag it for later.";
  const emptyState = (
    <div className="rounded-2xl border border-dashed border-border px-6 py-14 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-full bg-surface-accent/10 text-surface-accent">
        <BookOpenIcon className="size-5" aria-hidden />
      </div>
      <p className="mt-4 font-medium">{emptyTitle}</p>
      <p className="mt-1 text-sm text-muted-foreground">{emptyDescription}</p>
      {hiddenCompletedCount > 0 ? (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            setViewState((current) => ({
              ...current,
              filters: { ...current.filters, includeCompleted: true },
            }))
          }
          className="mt-5"
        >
          Show completed tasks
        </Button>
      ) : hasFilters ? (
        <Button
          type="button"
          variant="outline"
          onClick={clearFilters}
          className="mt-5"
        >
          Clear filters
        </Button>
      ) : (
        <Button type="button" onClick={openDrawer} className="mt-5">
          <PlusIcon aria-hidden />
          Create your first note
        </Button>
      )}
    </div>
  );
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    selectableNotes.length > 0 &&
    selectableNotes.every((note) => selectedIdSet.has(note.id));
  const selectedInViewCount = selectableNotes.filter((note) =>
    selectedIdSet.has(note.id),
  ).length;
  const selectedOutsideViewCount = selectedIds.length - selectedInViewCount;

  function renderTaskRow(note: Note) {
    const properties = readNoteProperties(note.tags);
    const title = note.title || "Untitled note";
    const completed = isCompletedTask(properties);
    const summary = notePropertySummary(note.tags);
    const imageIds = extractImageIds(note.content);
    const selectClass =
      "h-9 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";
    const dateClass =
      "h-11 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";

    return (
      <li
        key={note.id}
        data-task-row=""
        className={cn(
          "flex flex-col gap-3 rounded-xl border bg-card/70 p-3 sm:flex-row sm:items-center",
          completed && "bg-muted/40",
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <NoteBulkSelect
            title={title}
            checked={selectedIds.includes(note.id)}
            onToggle={() => toggleSelected(note.id)}
            className="-m-3"
          />
          <label className="-m-3 grid size-11 shrink-0 place-items-center">
            <Checkbox
              checked={completed}
              aria-label={`Mark ${title} ${completed ? "not complete" : "complete"}`}
              onChange={(event) => {
                const checked = event.target.checked;
                const patch: NotePropertyPatch = {
                  completedAt: checked ? localDateTimeValue() : null,
                };
                if (checked) patch.status = "done";
                else if (properties.status === "done") patch.status = "todo";
                void updateTaskProperty(note, patch);
              }}
              className="size-4"
            />
          </label>
          <div className="min-w-0">
            <div className="flex items-start gap-2">
              <NoteImageThumb
                imageIds={imageIds}
                title={note.title || "Untitled note"}
                alt={getImageAlt(note.content, imageIds[0])}
              />
              <NoteTitleLink
                note={note}
                preview={previewLinkHandlers}
                className={cn(
                  "min-w-0 flex-1 line-clamp-2 break-words text-sm font-semibold",
                  completed &&
                    "text-muted-foreground line-through decoration-muted-foreground/60",
                )}
              >
                {note.title}
              </NoteTitleLink>
            </div>
            {summary ? (
              <TaskPropertyBadges tags={note.tags} className="mt-1.5" max={3} />
            ) : (
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                No due date
              </p>
            )}
            <NoteTagBadges
              tags={note.tags}
              max={2}
              nowrap
              className="mt-1.5"
              badgeClassName="max-w-[7rem]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Combobox
            label={`Status for ${note.title || "Untitled note"}`}
            options={STATUS_OPTIONS}
            value={properties.status ?? ""}
            onValueChange={(value) => {
              const status = (value || null) as TaskStatus | null;
              void updateTaskProperty(note, {
                status,
                completedAt:
                  status === "done"
                    ? (properties.completedAt ?? localDateTimeValue())
                    : null,
              });
            }}
            className={selectClass}
          />
          <Combobox
            label={`Priority for ${note.title || "Untitled note"}`}
            options={PRIORITY_OPTIONS}
            value={properties.priority ?? ""}
            onValueChange={(value) =>
              void updateTaskProperty(note, {
                priority: (value || null) as Priority | null,
              })
            }
            className={selectClass}
          />
          <DateField
            aria-label={`Due date for ${note.title || "Untitled note"}`}
            label="Due date"
            value={properties.due?.value.slice(0, 10) ?? ""}
            onChange={(value) =>
              void updateTaskProperty(note, { due: value || null })
            }
            className={dateClass}
          />
        </div>
      </li>
    );
  }

  function renderReminderRow(note: Note) {
    const properties = readNoteProperties(note.tags);
    const completed = isNoteComplete(properties);
    const title = note.title || "Untitled note";
    const imageIds = extractImageIds(note.content);
    const remindDate = properties.remindAt?.slice(0, 10) ?? "";
    const remindTime = properties.remindAt?.slice(11) ?? "";
    const fixedRecurrence = FIXED_RECURRENCES.find(
      (value) => value === properties.recurrence,
    );
    const repeatValue =
      fixedRecurrence ??
      (/^\d{1,3}d$/.test(properties.recurrence ?? "") ? "custom" : "");
    const selectClass =
      "h-9 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";
    const dateClass =
      "h-11 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";

    return (
      <li
        key={note.id}
        data-reminder-row=""
        className={cn(
          "flex flex-col gap-3 rounded-xl border bg-card/70 p-3 sm:flex-row sm:items-center",
          completed && "bg-muted/40",
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <NoteBulkSelect
            title={title}
            checked={selectedIds.includes(note.id)}
            onToggle={() => toggleSelected(note.id)}
            className="-m-3"
          />
          <label className="-m-3 grid size-11 shrink-0 place-items-center">
            <Checkbox
              checked={completed}
              aria-label={`Mark ${title} ${completed ? "not done" : "done"}`}
              onChange={(event) => completeReminder(note, event.target.checked)}
              className="size-4"
            />
          </label>
          <div className="min-w-0">
            <div className="flex items-start gap-2">
              <NoteImageThumb
                imageIds={imageIds}
                title={title}
                alt={getImageAlt(note.content, imageIds[0])}
              />
              <NoteTitleLink
                note={note}
                preview={previewLinkHandlers}
                className={cn(
                  "min-w-0 flex-1 line-clamp-2 break-words text-sm font-semibold",
                  completed &&
                    "text-muted-foreground line-through decoration-muted-foreground/60",
                )}
              >
                {note.title}
              </NoteTitleLink>
            </div>
            <TaskPropertyBadges tags={note.tags} className="mt-1.5" max={3} />
            <NoteTagBadges
              tags={note.tags}
              max={2}
              nowrap
              className="mt-1.5"
              badgeClassName="max-w-[7rem]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <DateField
            aria-label={`Reminder date for ${title}`}
            label="Reminder date"
            value={remindDate}
            onChange={(value) => {
              const date = value?.slice(0, 10) ?? "";
              void updateTaskProperty(note, {
                remindAt: date
                  ? remindTime
                    ? `${date}T${remindTime}`
                    : date
                  : null,
              });
            }}
            className={dateClass}
          />
          <TimeField
            aria-label={`Reminder time for ${title}`}
            label="Reminder time"
            value={remindTime}
            disabled={!remindDate}
            onChange={(value) =>
              void updateTaskProperty(note, {
                remindAt: remindDate
                  ? value
                    ? `${remindDate}T${value}`
                    : remindDate
                  : null,
              })
            }
            className={dateClass}
          />
          <Combobox
            label={`Repeat for ${title}`}
            options={INLINE_RECURRENCE_OPTIONS}
            value={repeatValue}
            onValueChange={(value) =>
              void updateTaskProperty(note, {
                recurrence: (value || null) as Recurrence | null,
              })
            }
            className={selectClass}
          />
          <Combobox
            label={`Snooze for ${title}`}
            options={SNOOZE_OPTIONS}
            value={properties.snooze ?? ""}
            onValueChange={(value) =>
              void updateTaskProperty(note, {
                snooze: (value || null) as SnoozeDuration | null,
              })
            }
            className={selectClass}
          />
        </div>
      </li>
    );
  }

  function renderNoteCard(note: Note) {
    const selected = selectedIds.includes(note.id);
    const dense = viewState.density === "dense";
    const showCardField = (field: string) =>
      viewState.cardFields.includes(field as (typeof viewState.cardFields)[number]);
    const imageIds = extractImageIds(note.content);
    const readableContent = imageIds
      .reduce(
        (value, id) => stripImageReferences(value, id),
        note.content,
      )
      .trim();
    const words = countWords(readableContent);
    const readingMinutes = Math.max(1, Math.ceil(words / 220));
    const preview = readableContent.slice(0, 700);
    const coverImageId = imageIds[0];
    // A cover consumes vertical space, so keep its badge row to one line and
    // summarize the tags that do not fit instead of pushing the excerpt out.
    const notebookName = note.notebookId
      ? notebooksById.get(note.notebookId)?.name ?? null
      : null;
    // Cover cards keep their badge row to one line. Without a cover the row can
    // wrap, so ordinary tags get more room instead of collapsing to +N too soon.
    const badgeSlots = coverImageId ? (note.pinned ? 1 : 2) : 4;
    const actionsOpen = expandedActionsId === note.id;
    const noteHref = `/notes/${note.id}`;

    const handlePreviewPointerEnter: PointerEventHandler<HTMLAnchorElement> = (
      event,
    ) => {
      if (event.pointerType !== "mouse") return;
      closeActions();
      schedulePreviewOpen(note, event.currentTarget);
    };
    const handlePreviewPointerLeave: PointerEventHandler<HTMLAnchorElement> = (
      event,
    ) => {
      if (event.pointerType === "mouse") schedulePreviewClose();
    };
    const handlePreviewFocus: FocusEventHandler<HTMLAnchorElement> = (
      event,
    ) => {
      if (suppressPreviewFocusRef.current) return;
      closeActions();
      openPreview(
        note,
        event.currentTarget,
        event.currentTarget.matches(":focus-visible"),
      );
    };
    const previewLinkProps = {
      onPointerEnter: handlePreviewPointerEnter,
      onPointerLeave: handlePreviewPointerLeave,
      onFocus: handlePreviewFocus,
      onBlur: schedulePreviewClose,
      onClick: closePreview,
    };

    return (
      <Card
        key={note.id}
        data-density={viewState.density}
        className={cn(
          "group relative flex min-w-0 flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:border-surface-accent/40 hover:shadow-xl motion-reduce:transition-none motion-reduce:hover:translate-y-0",
          dense ? "h-[18rem]" : "h-[24rem]",
          selected && "ring-2 ring-surface-accent/50",
        )}
      >
        {coverImageId && showCardField("images") ? (
          <div
            data-note-card-cover=""
            className="relative h-32 w-full shrink-0 overflow-hidden border-b bg-muted"
          >
            <Image
              src={imageUrl(coverImageId)}
              alt={getImageAlt(note.content, coverImageId) || `Image attached to ${note.title}`}
              fill
              loading="lazy"
              unoptimized
              sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
              className="object-cover transition duration-300 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
            {imageIds.length > 1 && (
              <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                +{imageIds.length - 1} more
              </span>
            )}
          </div>
        ) : null}

        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          <div
            data-note-card-body=""
            className={cn("flex min-h-0 flex-1 flex-col", dense ? "p-3" : "p-4")}
          >
            <div
              data-note-card-badges=""
              className={cn(
                "flex min-w-0 shrink-0 items-center gap-1.5",
                coverImageId && showCardField("images")
                  ? "flex-nowrap overflow-hidden"
                  : "flex-wrap",
              )}
            >
              {notebookName && showCardField("notebook") && (
                <Badge
                  variant="outline"
                  className="min-w-0 max-w-[7rem] shrink truncate rounded-full text-[11px]"
                >
                  <BookOpenIcon className="size-3 shrink-0" aria-hidden />
                  <span className="truncate">{notebookName}</span>
                </Badge>
              )}
              {note.pinned && (
                <Badge
                  variant="secondary"
                  title="Pinned"
                  data-note-card-pinned=""
                  className="shrink-0 rounded-full px-2 py-0.5 text-[10px]"
                >
                  <PinIcon className="size-3" aria-hidden />
                  <span className="sr-only">Pinned</span>
                </Badge>
              )}
              {showCardField("tags") ? (
                <NoteTagBadges
                  tags={note.tags}
                  max={badgeSlots}
                  nowrap={Boolean(coverImageId && showCardField("images"))}
                  badgeClassName={
                    coverImageId && showCardField("images")
                      ? "max-w-[5.5rem]"
                      : "max-w-[8.5rem]"
                  }
                />
              ) : null}
            </div>

            <div className="mt-3 flex items-start gap-2.5">
              <label
                data-note-card-select=""
                className="-m-3.5 grid size-11 shrink-0 cursor-pointer place-items-center"
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleSelected(note.id)}
                  aria-label={`Select ${note.title || "Untitled note"}`}
                  className="mt-0.5 size-4 cursor-pointer"
                  style={{ accentColor: "var(--surface-accent)" }}
                />
              </label>
              <div className="min-w-0 flex-1">
                <Link
                  data-note-card-title=""
                  href={noteHref}
                  {...previewLinkProps}
                  className="line-clamp-2 break-words font-sans text-base font-semibold leading-snug tracking-tight hover:text-surface-accent focus-visible:underline"
                >
                  {note.title}
                </Link>
                {showCardField("properties") ? (
                  <TaskPropertyBadges
                    tags={note.tags}
                    max={2}
                    nowrap
                    omit={showCardField("due") ? undefined : ["due", "remind"]}
                    className="mt-2"
                  />
                ) : null}
                {showCardField("metadata") ? (
                  <div
                    data-note-card-meta=""
                    className="mt-2 flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px] text-muted-foreground"
                  >
                    <ClockIcon className="size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">
                      {words} word{words === 1 ? "" : "s"} · {readingMinutes} min
                      read
                    </span>
                    <span className="shrink-0 text-muted-foreground/60" aria-hidden>
                      ·
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
                      suppressHydrationWarning
                      data-note-date=""
                    >
                      <CalendarIcon className="size-3.5" aria-hidden />
                      Updated {formatRelativeDate(note.updatedAt)}
                      <span className="sr-only">
                        {" "}
                        ({formatExactDate(note.updatedAt)})
                      </span>
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {showCardField("excerpt") ? (
              <div
                data-note-card-excerpt=""
                className="relative mt-3 min-h-6 flex-1 overflow-hidden"
              >
                {preview ? (
                  <MarkdownPreview
                    content={preview}
                    className={cn(
                      "text-sm [&>blockquote]:line-clamp-2 [&>h1]:line-clamp-2 [&>h2]:line-clamp-2 [&>h3]:line-clamp-2 [&>ol]:line-clamp-3 [&>p]:line-clamp-4 [&>pre]:line-clamp-3 [&>ul]:line-clamp-3",
                      dense && "[&>p]:line-clamp-2 [&>ul]:line-clamp-2",
                    )}
                  />
                ) : (
                  <p className="text-sm italic text-muted-foreground">
                    No content yet.
                  </p>
                )}
                {preview && (
                  <div
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card"
                    aria-hidden
                  />
                )}
              </div>
            ) : null}

            <div
              data-note-card-footer=""
              className="mt-2.5 flex shrink-0 items-center gap-2 border-t pt-2"
            >
              <OpenNoteButton
                noteId={note.id}
                label="Open note"
                onClick={closePreview}
                className="min-w-0"
              />
              <NoteActionsTrigger
                title={note.title || "Untitled note"}
                noteId={note.id}
                open={actionsOpen}
                menuId={actionsMenuId}
                onToggle={(anchor) => toggleActions(note, anchor)}
              />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const editorStyle: CSSProperties = {
    bottom: `calc(5rem + var(--safe-bottom) + ${keyboardInset}px)`,
    maxHeight: Math.max(200, viewport.height - 112),
  };
  const editorFormStyle: CSSProperties = {
    maxHeight: Math.min(680, Math.max(180, viewport.height - 192)),
  };

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="notes-paper min-h-dvh focus:outline-none"
    >
      <div
        className={cn(
          "mx-auto w-full max-w-6xl px-6 pt-8",
          drawerOpen
            ? "pb-[calc(min(82dvh,700px)+var(--safe-bottom))] md:pb-[calc(8rem+var(--safe-bottom))]"
            : "pb-[calc(7rem+var(--safe-bottom))]",
        )}
      >
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-sans text-2xl font-bold tracking-tight text-foreground">
              My Notes
            </h1>
            <p className="text-sm text-muted-foreground">
              {user.name || user.email || "Signed in"}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ViewSwitcher userId={user.id} />
            <AppearanceControls />
            <Separator orientation="vertical" className="hidden h-5 sm:block" />
            <NotesActionsMenu
              onOpenPalette={() => {
                paletteReturnFocusRef.current = actionsMenuTriggerRef.current;
                setPaletteOpen(true);
              }}
              onOpenShortcuts={() => {
                shortcutsReturnFocusRef.current = actionsMenuTriggerRef.current;
                setShortcutsOpen(true);
              }}
              onSignOut={handleSignOut}
              triggerRef={actionsMenuTriggerRef}
            />
          </div>
        </header>

        {error && !drawerOpen && (
          <p
            role="alert"
            className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <section
          className="space-y-4"
          aria-label="Your notes"
          aria-hidden={!workspaceView.hydrated}
          style={{ visibility: workspaceView.hydrated ? undefined : "hidden" }}
        >
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search notes by title, content, or tag..."
                aria-label="Search notes"
                aria-busy={loading || searchPending}
                className="h-12 bg-card/90 pl-9 backdrop-blur-sm"
              />
            </div>

            <FilterMenu
              tags={visibleAvailableTags}
              notebooks={notebooks}
              pinnedOnly={pinnedOnly}
              activeNotebook={activeNotebookFilter}
              activeTags={effectiveTags}
              onTogglePinned={() => setPinnedOnly((current) => !current)}
              onSelectNotebook={setActiveNotebook}
              onToggleTag={(tag) =>
                setActiveTags((current) =>
                  current.includes(tag)
                    ? current.filter((item) => item !== tag)
                    : [...current, tag],
                )
              }
              onClearTags={() => setActiveTags([])}
              onClearAll={clearFilters}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
                {loadingMore
                  ? "Loading more notes..."
                  : loading || searchPending
                    ? "Searching notes..."
                    : `${visibleNotes.length} note${visibleNotes.length === 1 ? "" : "s"}`}
              </p>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Label htmlFor="note-sort" className="text-xs text-muted-foreground">
                  Sort
                </Label>
                <Combobox
                  id="note-sort"
                  label="Sort notes"
                  value={viewState.sort}
                  onValueChange={(value) => setViewSort(value as ViewSort)}
                  options={SORT_COMBOBOX_OPTIONS}
                  align="end"
                  className="h-9 w-40 rounded-md md:w-44"
                  searchPlaceholder="Search sort options"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={selectAllVisible}
                  disabled={selectableNotes.length === 0}
                  aria-pressed={allVisibleSelected}
                  title="Select all notes currently loaded in this view"
                  className="h-9 px-2 text-xs"
                >
                  {allVisibleSelected ? "Clear selection" : "Select all"}
                </Button>
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div
                role="group"
                aria-label="Bulk actions"
                className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/90 px-3 py-2 backdrop-blur-sm"
              >
                <span className="mr-1 text-sm font-medium">
                  {selectedIds.length} selected
                </span>
                <span
                  data-bulk-selection-scope=""
                  className="mr-1 text-xs text-muted-foreground"
                >
                  {selectedOutsideViewCount > 0
                    ? `${selectedInViewCount} in this view · ${selectedOutsideViewCount} from other views`
                    : `${selectableNotes.length} loaded in this view`}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("pin")}
                  disabled={bulkBusy}
                >
                  Pin
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("unpin")}
                  disabled={bulkBusy}
                >
                  Unpin
                </Button>
                <Separator orientation="vertical" className="h-5" />
                <Label htmlFor="bulk-notebook" className="text-xs">
                  Move to
                </Label>
                <Combobox
                  id="bulk-notebook"
                  label="Notebook for selected notes"
                  options={bulkNotebookOptions}
                  value={bulkNotebook}
                  placeholder="Choose..."
                  clearLabel="Choose..."
                  clearable
                  onValueChange={setBulkNotebook}
                  className="w-40 shrink-0 text-xs md:w-44"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("moveToNotebook")}
                  disabled={bulkBusy || !bulkNotebook}
                  className="min-h-11 md:min-h-0"
                >
                  Move
                </Button>
                <Separator orientation="vertical" className="h-5" />
                <Label htmlFor="bulk-kind" className="text-xs">
                  Set kind
                </Label>
                <Combobox
                  id="bulk-kind"
                  label="Kind for selected notes"
                  options={BULK_KIND_OPTIONS}
                  value={bulkKind}
                  placeholder="Choose..."
                  clearLabel="Choose..."
                  clearable
                  onValueChange={(value) => setBulkKind(value as NoteKind | "")}
                  className="w-36 shrink-0 text-xs md:w-40"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("setKind")}
                  disabled={bulkBusy || !bulkKind}
                  className="min-h-11 md:min-h-0"
                >
                  Change kind
                </Button>
                <Separator orientation="vertical" className="h-5" />
                <TagsIcon className="size-3.5 text-muted-foreground" aria-hidden />
                <TagPicker
                  label="Tag for selected notes"
                  value={bulkTag}
                  onChange={setBulkTag}
                  availableTags={pickerTags}
                  placeholder="tag"
                  onEnter={() => void runBulkAction("addTag")}
                  inputClassName="h-8 w-24 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("addTag")}
                  disabled={bulkBusy || !bulkTagName}
                >
                  Add tag
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void runBulkAction("removeTag")}
                  disabled={bulkBusy || !bulkTagName}
                >
                  Remove tag
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={deleteSelected}
                  disabled={bulkBusy}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2Icon className="size-3.5" aria-hidden />
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                  disabled={bulkBusy}
                >
                  Clear
                </Button>
              </div>
            )}

            {loading && notes.length === 0 ? (
              <div
                className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
                aria-hidden
              >
                {[0, 1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="surface-shadow h-52 animate-pulse rounded-2xl border bg-card/60"
                  />
                ))}
              </div>
            ) : viewState.kind === "tasks" ? (
              taskGroups.length === 0 ? (
                emptyState
              ) : (
                <div data-view-tasks="" className="grid gap-4">
                  {taskGroups.map((group) => {
                    const headingId = `${taskGroupId}-${group.id}`;
                    return (
                      <section
                        key={group.id}
                        role="group"
                        aria-labelledby={headingId}
                        className="rounded-2xl border bg-card/40 p-4"
                      >
                        <div className="mb-3 flex items-center gap-2">
                          <h2
                            id={headingId}
                            className="text-sm font-semibold"
                          >
                            {group.label}
                          </h2>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            {group.notes.length}
                          </span>
                        </div>
                        <ul className="grid gap-2">
                          {group.notes.map(renderTaskRow)}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )
            ) : viewState.kind === "reminders" ? (
              reminderNotes.length === 0 ? (
                emptyState
              ) : (
                <div
                  data-view-reminders=""
                  data-view-reminders-agenda=""
                  className="grid gap-4"
                >
                  {reminderAgenda.map((group) => {
                    const headingId = `${agendaGroupId}-${group.id}`;
                    return (
                      <section
                        key={group.id}
                        role="group"
                        aria-labelledby={headingId}
                        className="rounded-2xl border bg-card/40 p-4"
                      >
                        <div className="mb-3 flex items-center gap-2">
                          <h2
                            id={headingId}
                            className="text-sm font-semibold"
                          >
                            {group.label}
                          </h2>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                            {group.notes.length}
                          </span>
                        </div>
                        <ul className="grid gap-2">
                          {group.notes.map(renderReminderRow)}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )
            ) : viewState.kind === "board" ? (
              taskNotes.length === 0 ? (
                emptyState
              ) : (
                <BoardView
                  notes={taskNotes}
                  notebooks={notebooks}
                  preview={previewLinkHandlers}
                  selectedIds={selectedIds}
                  onToggleSelected={toggleSelected}
                  onUpdateProperty={(note, patch) => {
                    void updateTaskProperty(note, patch);
                  }}
                  onShowActions={(note, anchor) => toggleActions(note, anchor)}
                  actionsOpenId={expandedActionsId}
                  actionsMenuId={actionsMenuId}
                  density={viewState.density}
                  cardFields={viewState.cardFields}
                  boardColumns={viewState.boardColumns}
                />
              )
            ) : viewState.kind === "table" ? (
              visibleNotes.length === 0 ? (
                emptyState
              ) : (
                <TableView
                  notes={visibleNotes}
                  notebooks={notebooks}
                  preview={previewLinkHandlers}
                  selectedIds={selectedIds}
                  onToggleSelected={toggleSelected}
                  sort={viewState.sort}
                  onSortChange={setViewSort}
                  onUpdateProperty={(note, patch) => {
                    void updateTaskProperty(note, patch);
                  }}
                  onUpdateFields={(note, patch) => {
                    void updateNoteFields(note, patch);
                  }}
                  onShowActions={(note, anchor) => toggleActions(note, anchor)}
                  actionsOpenId={expandedActionsId}
                  actionsMenuId={actionsMenuId}
                  density={viewState.density}
                  cardFields={viewState.cardFields}
                />
              )
            ) : viewState.kind === "calendar" ? (
              <CalendarView
                notes={visibleNotes}
                notebooks={notebooks}
                preview={previewLinkHandlers}
                selectedIds={selectedIds}
                onToggleSelected={toggleSelected}
                onUpdateProperty={(note, patch) => {
                  void updateTaskProperty(note, patch);
                }}
                onShowActions={(note, anchor) => toggleActions(note, anchor)}
                actionsOpenId={expandedActionsId}
                actionsMenuId={actionsMenuId}
              />
            ) : visibleNotes.length === 0 ? (
              emptyState
            ) : !gridReady ? (
                <div className="grid grid-cols-1 gap-4 min-[520px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {visibleNotes.map(renderNoteCard)}
                </div>
              ) : (
                <div
                  ref={gridRef}
                  className="relative w-full"
                  style={{ minHeight: virtualizer.getTotalSize() }}
                >
                  {virtualizer.getVirtualItems().map((row) => (
                    <div
                      key={row.key}
                      data-index={row.index}
                      ref={virtualizer.measureElement}
                      className="absolute left-0 top-0 grid w-full grid-cols-1 gap-4 pb-4 min-[520px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
                      style={{
                        transform: `translateY(${row.start - virtualizer.options.scrollMargin}px)`,
                      }}
                    >
                      {visibleNotes
                        .slice(row.index * gridColumns, (row.index + 1) * gridColumns)
                        .map(renderNoteCard)}
                    </div>
                  ))}
                </div>
              )}

            {nextCursor && (
              <div className="flex justify-center pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={loadMore}
                  disabled={loading || loadingMore}
                >
                  {loadingMore ? "Loading more..." : "Load more notes"}
                </Button>
              </div>
            )}
        </section>
      </div>

      {actionsNote && actionsAnchor && (
        <NoteCardActions
          key={actionsNote.id}
          note={actionsNote}
          anchor={actionsAnchor}
          menuId={actionsMenuId}
          notebooks={notebooks}
          availableTags={visibleAvailableTags}
          pendingAction={pendingAction}
          onClose={closeActions}
          onEdit={startEditing}
          onTogglePin={(note) => void togglePinFromMenu(note)}
          onDelete={deleteNote}
          onDuplicate={(note) => void duplicateNote(note)}
          onConvertKind={(note, kind) => void convertNoteKind(note, kind)}
          onPatchProperty={(note, patch, message) =>
            void patchFromMenu(note, patch, message)
          }
          onUpdateFields={(note, patch) => void updateNoteFields(note, patch)}
          onAddTag={(note, tag) => void addTagFromMenu(note, tag)}
          onDismissReminder={(note) => void dismissReminderFromMenu(note)}
          autoFocus={actionsAutoFocus}
          onReturnFocus={returnFocusToActions}
        />
      )}

      {previewNote && previewAnchor && (
        <NotePreview
          note={previewNote}
          anchor={previewAnchor}
          onClose={closePreview}
          onCancelClose={cancelPreviewClose}
          onReturnFocus={returnFocusToPreview}
          autoFocus={previewAutoFocus}
          variant={previewFromCalendar ? "calendar" : "default"}
          trapFocus={!previewFromCalendar || previewOpenedByFocus}
          notebookName={
            previewFromCalendar && previewNote.notebookId
              ? (notebooks.find((item) => item.id === previewNote.notebookId)?.name ?? null)
              : null
          }
        />
      )}

      <CommandPalette
        open={paletteOpen}
        tags={visibleAvailableTags}
        notebooks={notebooks}
        notes={notes}
        pinnedOnly={pinnedOnly}
        activeNotebook={activeNotebookFilter}
        canSave={drawerOpen && Boolean(form.title.trim())}
        currentView={viewState.kind}
        onClose={() => {
          setPaletteOpen(false);
          paletteReturnFocusRef.current = null;
        }}
        onNewNote={openNoteKind}
        onSaveNote={() => void persistNote()}
        onApplyTemplate={applyTemplate}
        onTogglePinnedFilter={() => setPinnedOnly((current) => !current)}
        onSelectView={selectWorkspaceView}
        onSaveView={() => requestViewSwitcherSave(viewState.filters)}
        onClearFilters={clearFilters}
        onFilterTag={(tag) => {
          clearFilters();
          setActiveTags([tag]);
        }}
        onFilterNotebook={(notebookId) => {
          clearFilters();
          setActiveNotebook(notebookId);
        }}
        onOpenNote={startEditing}
        onNavigate={(href) => router.push(href)}
        returnFocusRef={paletteReturnFocusRef}
      />

      <ShortcutsHelp
        open={shortcutsOpen}
        onOpenChange={(next) => {
          setShortcutsOpen(next);
          if (!next) shortcutsReturnFocusRef.current = null;
        }}
        trigger={false}
        returnFocusRef={shortcutsReturnFocusRef}
      />

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-3 pb-[calc(1rem+var(--safe-bottom))] pr-[calc(1rem+var(--safe-right))] pl-[calc(1rem+var(--safe-left))]">
        {toast && (
          <div
            ref={toastRef}
            role={toast.actionLabel ? "alertdialog" : "status"}
            aria-live={toast.actionLabel ? undefined : "polite"}
            aria-label={toast.actionLabel ? toast.message : undefined}
            aria-atomic="true"
            className={cn(
              "note-toast-enter pointer-events-auto flex w-[min(92vw,28rem)] items-center gap-3 rounded-xl border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl",
              toast.actionLabel && "border-surface-accent/50 bg-popover/95",
            )}
          >
            <span className="flex-1">{toast.message}</span>
            {toast.actionLabel && (
              <Button
                ref={toastActionRef}
                type="button"
                variant="outline"
                size="sm"
                data-toast-undo=""
                onClick={() => toast.onAction?.()}
                className="min-h-11 gap-1.5 border-surface-accent/60 px-3 text-surface-accent hover:bg-surface-accent/10 md:min-h-8"
              >
                <Undo2Icon className="size-4" aria-hidden />
                {toast.actionLabel}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Dismiss notification"
              onClick={dismissToast}
              className="size-7"
            >
              <XIcon className="size-4" />
            </Button>
          </div>
        )}

        {drawerOpen && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-[calc(4.625rem+var(--safe-bottom))] left-1/2 hidden size-3 -translate-x-1/2 rotate-45 border-b border-r border-border/80 bg-card/95 md:block"
          />
        )}

        <section
          ref={editorRef}
          id="note-drawer"
          role="dialog"
          aria-modal={drawerOpen ? true : undefined}
          aria-label="Note editor"
          tabIndex={-1}
          aria-hidden={!drawerOpen}
          inert={!drawerOpen}
          data-note-editor=""
          data-state={drawerOpen ? "open" : "closed"}
          className={cn(
            "note-editor surface-shadow font-sans pointer-events-auto fixed inset-x-3 z-50 mx-auto w-auto max-w-6xl overflow-hidden rounded-2xl border border-border/80 bg-card/95 shadow-2xl backdrop-blur-xl transition duration-200 ease-out motion-reduce:transition-none md:inset-x-auto md:left-1/2 md:right-auto md:w-[min(56rem,calc(100vw-4rem))] md:-translate-x-1/2",
            drawerOpen
              ? "visible translate-y-0 opacity-100"
              : "invisible pointer-events-none translate-y-3 opacity-0",
          )}
          style={editorStyle}
        >
          <div
            onTouchStart={handleDrawerTouchStart}
            onTouchEnd={handleDrawerTouchEnd}
          >
            <div
              className="mx-auto mt-2 h-1 w-10 rounded-full bg-muted-foreground/30 sm:hidden"
              aria-hidden
            />
            <div className="flex items-center justify-between gap-3 border-b bg-background/40 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="truncate font-sans text-sm font-semibold">
                  {editingId ? "Edit note" : "New note"}
                </h2>
                {formHasContent && (
                  <Badge variant="secondary" className="rounded-full text-[10px]">
                    Draft
                  </Badge>
                )}
                <span className="truncate text-[11px] text-muted-foreground">
                  {draftStatusLabel}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {editingNote && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={
                        editingNote.pinned ? "Unpin note" : "Pin note"
                      }
                      aria-pressed={editingNote.pinned}
                      title={editingNote.pinned ? "Unpin note" : "Pin note"}
                      disabled={saving}
                      onClick={() => void togglePinFromMenu(editingNote)}
                      className="size-11 md:size-7"
                    >
                      <PinIcon
                        className={cn(
                          "size-3.5",
                          editingNote.pinned && "text-surface-accent",
                        )}
                      />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Duplicate note"
                      title="Duplicate note"
                      disabled={saving}
                      onClick={() => void duplicateNote(editingNote)}
                      className="size-11 md:size-7"
                    >
                      <CopyIcon className="size-3.5" />
                    </Button>
                    <Button
                      ref={editorShareButtonRef}
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Share note"
                      title="Share note"
                      disabled={saving}
                      onClick={() => void openEditorShare()}
                      className="size-11 md:size-7"
                    >
                      <Share2Icon className="size-3.5" />
                    </Button>
                    <Button
                      ref={editorHistoryButtonRef}
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Version history for ${editingNote.title || "Untitled note"}`}
                      title="Version history"
                      disabled={saving}
                      onClick={() => setHistoryOpen(true)}
                      className="size-11 md:size-7"
                    >
                      <HistoryIcon className="size-3.5" />
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Collapse editor"
                  onClick={closeDrawer}
                  className="size-11 md:size-7"
                >
                  <ChevronDownIcon className="size-4" />
                </Button>
              </div>
            </div>
            {error && (
              <div
                ref={editorErrorRef}
                role="alert"
                tabIndex={-1}
                className="border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive focus:outline-none"
              >
                {error}
              </div>
            )}
            {recoveredDraft && (
              <div
                data-recovered-draft=""
                role={recoveredDraft.kind === "recovered" ? "status" : "alert"}
                className="flex flex-wrap items-center gap-2 border-t bg-muted/50 px-4 py-2 text-xs"
              >
                <span className="min-w-0 flex-1">
                  {recoveredDraft.kind === "recovered"
                    ? "Draft recovered from this device."
                    : recoveredDraft.kind === "deleted"
                      ? "The note this draft came from was deleted. It is now a new note draft."
                      : "This note changed in another session after the draft was saved."}
                </span>
                {recoveredDraft.kind === "changed" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => applyRecoveredNote(recoveredDraft.note)}
                  >
                    Use saved note
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRecoveredDraft(null)}
                >
                  Dismiss
                </Button>
              </div>
            )}
          </div>

            <ScrollSlider
              asChild
              className="overflow-y-auto overscroll-contain p-4"
            >
              <form
                onSubmit={handleFormSubmit}
                aria-busy={saving}
                style={editorFormStyle}
              >
              <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="note-title">Title</Label>
                    <Input
                      ref={titleRef}
                      id="note-title"
                      value={form.title}
                      onChange={(event) => {
                        markDraftDirty();
                        setForm((current) => ({
                          ...current,
                          title: event.target.value,
                        }));
                      }}
                      placeholder="Untitled note"
                    />
                  </div>

                  <TagPicker
                    id="note-tags"
                    label="Tags"
                    value={form.tags}
                    onChange={(next) => {
                      markDraftDirty();
                      setForm((current) => ({ ...current, tags: next }));
                    }}
                    availableTags={pickerTags}
                    multiple
                    description="Comma separated, up to 10 tags. Properties are managed below."
                  />

                  <div className="space-y-1">
                    <Label htmlFor="note-notebook">Notebook</Label>
                    <Combobox
                      id="note-notebook"
                      label="Notebook"
                      options={editorNotebookOptions}
                      value={form.notebookId ?? ""}
                      placeholder="Unorganized"
                      onValueChange={(value) => {
                        markDraftDirty();
                        setForm((current) => ({
                          ...current,
                          notebookId: value || null,
                        }));
                      }}
                    />
                  </div>

                  <NotePropertiesPanel
                    key={editingId ?? "new"}
                    tags={form.propertyTags}
                    disabled={saving}
                    onChange={(patch) => {
                      if (!patch.tags) return;
                      markDraftDirty();
                      setForm((current) => ({
                        ...current,
                        propertyTags: writePropertyTags(patch.tags ?? [], {}),
                      }));
                    }}
                  />

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button type="submit" disabled={saving} className="flex-1">
                      {saving
                        ? "Saving..."
                        : editingId
                          ? "Save changes"
                          : "Add note"}
                    </Button>
                    {(editingId || formHasContent) && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={discardDraft}
                      >
                        Discard draft
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {editorMode === "preview" ? (
                      <p className="text-sm font-medium">Content</p>
                    ) : (
                      <Label htmlFor="note-content">Content</Label>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Combobox
                        id="note-template"
                        label="Insert template"
                        placeholder="Template..."
                        searchPlaceholder="Search templates..."
                        options={NOTE_TEMPLATES.map((template) => ({
                          value: template.id,
                          label: template.label,
                          description: template.description,
                        }))}
                        value=""
                        onValueChange={applyTemplate}
                        align="start"
                        width={280}
                        className="h-7 w-auto px-2 text-[11px]"
                      />
                      <NoteEditorControls
                        mode={editorMode}
                        onModeChange={setEditorMode}
                        onImageFiles={(files) => void uploadImageFiles(files)}
                        uploadingImage={uploadingImage}
                      />
                    </div>
                  </div>

                  <div
                    data-editor-mode={editorMode}
                    className={cn(
                      "grid gap-3",
                      editorMode === "split" && "lg:grid-cols-2",
                    )}
                  >
                    {editorMode !== "preview" && (
                      <div className="min-w-0 space-y-3">
                      <div
                        role="toolbar"
                        aria-label="Text formatting"
                        className="flex flex-wrap gap-1 rounded-lg border bg-background/40 p-1"
                      >
                        {FORMAT_ACTIONS.map((action) => (
                          <Button
                            key={action.id}
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`${action.label}: ${action.text}`}
                            title={
                              FORMAT_SHORTCUTS[action.id]
                                ? `${action.label} (Ctrl/Cmd + ${action.id[0].toUpperCase()})`
                                : action.label
                            }
                            aria-keyshortcuts={FORMAT_SHORTCUTS[action.id]}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              if (action.id === "link") {
                                openLinkDialog();
                              } else {
                                handleFormatAction(action);
                              }
                            }}
                            className={cn(
                              "h-6 px-2 text-[11px]",
                              action.textClass,
                            )}
                          >
                            {action.text}
                          </Button>
                        ))}
                      </div>

                    {slashQuery && slashOptions.length > 0 && (
                      <div className="rounded-lg border bg-popover p-1 shadow-lg">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Slash commands
                        </p>
                        <ScrollSlider
                          as="div"
                          size="sm"
                          id={slashListId}
                          role="listbox"
                          aria-label="Slash commands"
                          className="max-h-52 overflow-y-auto"
                        >
                          {slashOptions.map((command, index) => (
                            <button
                              key={command.id}
                              id={`${slashListId}-${index}`}
                              type="button"
                              role="option"
                              aria-selected={index === slashIndex}
                              onMouseDown={(event) => event.preventDefault()}
                              onMouseEnter={() => setSlashIndex(index)}
                              onClick={() => applySlashCommand(command.id)}
                              className={cn(
                                "flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-xs",
                                index === slashIndex
                                  ? "bg-accent text-accent-foreground"
                                  : "hover:bg-muted/60",
                              )}
                            >
                              <span className="font-mono font-medium">
                                /{command.id}
                              </span>
                              <span className="text-muted-foreground">
                                {command.label}
                              </span>
                            </button>
                          ))}
                        </ScrollSlider>
                      </div>
                    )}

                    <Textarea
                        ref={contentRef}
                        id="note-content"
                        value={form.content}
                        maxLength={MAX_NOTE_CONTENT_LENGTH}
                        aria-describedby={
                          nearContentLimit
                            ? "note-content-help note-content-limit"
                            : "note-content-help"
                        }
                        aria-controls={slashQuery ? slashListId : undefined}
                        aria-activedescendant={
                          slashQuery && slashOptions.length > 0
                            ? `${slashListId}-${slashIndex}`
                            : undefined
                        }
                        onChange={(event) => {
                          markDraftDirty();
                          setForm((current) => ({
                            ...current,
                            content: event.target.value,
                          }));
                          updateSlashQuery(
                            event.target.value,
                            event.target.selectionStart ?? event.target.value.length,
                          );
                        }}
                        onSelect={(event) =>
                          updateSlashQuery(
                            event.currentTarget.value,
                            event.currentTarget.selectionStart ??
                              event.currentTarget.value.length,
                          )
                        }
                        onClick={(event) =>
                          updateSlashQuery(
                            event.currentTarget.value,
                            event.currentTarget.selectionStart ??
                              event.currentTarget.value.length,
                          )
                        }
                        onKeyDown={(event) => {
                          if (event.metaKey || event.ctrlKey) {
                            const key = event.key.toLowerCase();
                            if (key === "b" || key === "i") {
                              event.preventDefault();
                              event.stopPropagation();
                              const bold = key === "b";
                              applyFormat(
                                bold ? "**" : "_",
                                bold ? "**" : "_",
                                bold ? "bold text" : "italic text",
                              );
                              return;
                            }
                            if (key === "k") {
                              event.preventDefault();
                              event.stopPropagation();
                              openLinkDialog();
                              return;
                            }
                          }

                          if (event.key === "Escape" && slashQuery) {
                            event.preventDefault();
                            event.stopPropagation();
                            slashQueryKeyRef.current = null;
                            setSlashQuery(null);
                            return;
                          }

                          if (!slashQuery || slashOptions.length === 0) return;

                          if (event.key === "ArrowDown") {
                            event.preventDefault();
                            setSlashIndex(
                              (current) => (current + 1) % slashOptions.length,
                            );
                          } else if (event.key === "ArrowUp") {
                            event.preventDefault();
                            setSlashIndex(
                              (current) =>
                                (current - 1 + slashOptions.length) %
                                slashOptions.length,
                            );
                          } else if (event.key === "Enter" || event.key === "Tab") {
                            event.preventDefault();
                            applySlashCommand(slashOptions[slashIndex].id);
                          }
                        }}
                        onDragEnter={(event) => {
                          event.preventDefault();
                          setImageDragActive(true);
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDragLeave={() => setImageDragActive(false)}
                        onDrop={handleImageDrop}
                        onPaste={handleImagePaste}
                        placeholder="Write something..."
                        rows={editorMode === "split" ? 8 : 9}
                        className={cn(
                          "min-h-44 w-full font-sans",
                          editorMode === "split" && "lg:min-h-52",
                          imageDragActive && "border-surface-accent bg-surface-accent/5",
                        )}
                      />
                      </div>
                    )}

                    {editorMode !== "write" && (
                      <div
                        className={cn(
                          "min-w-0 rounded-lg border bg-background/50 p-3",
                          editorMode === "preview" && "min-h-52",
                        )}
                      >
                        {editorMode === "split" && (
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            <span className="lg:hidden">
                              Write + preview below
                            </span>
                            <span className="hidden lg:inline">Preview</span>
                          </p>
                        )}
                        <MarkdownPreview
                          content={form.content}
                          className="max-h-none [&_code]:font-sans [&_pre]:font-sans lg:max-h-56 lg:overflow-auto"
                          scrollSlider
                        />
                      </div>
                    )}
                  </div>

                  {(editorImageIds.length > 0 ||
                    stagedImageRemovals.length > 0) && (
                    <div className="rounded-lg border bg-background/40 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Attached images · {editorImageIds.length}
                        </p>
                        {stagedImageRemovals.length > 0 && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={undoImageRemovals}
                          >
                            <Undo2Icon className="size-3.5" aria-hidden />
                            Undo image removals
                          </Button>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {editorImageIds.map((id, index) => (
                          <div key={id} className="w-16 space-y-1">
                            <div className="group relative overflow-hidden rounded-lg border bg-muted">
                              <Image
                                src={imageUrl(id)}
                                alt={getImageAlt(form.content, id) || "Attached image"}
                                width={64}
                                height={64}
                                unoptimized
                                className="size-16 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => removeEditorImage(id)}
                                aria-label={`Remove attached image ${index + 1}: ${getImageAlt(form.content, id) || "Attached image"}`}
                                className="touch-remove-control absolute inset-x-0 bottom-0 bg-background/90 py-0.5 text-[10px] font-medium text-destructive opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none"
                              >
                                Remove
                              </button>
                            </div>
                            <Input
                              aria-label={`Alt text for image ${index + 1}`}
                              value={getImageAlt(form.content, id)}
                              onChange={(event) =>
                                changeImageAlt(id, event.target.value)
                              }
                              placeholder="Alt text"
                              className="h-8 w-16 px-1.5 text-[11px]"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <div className="space-y-1">
                      <p id="note-content-help">
                        Markdown supported — headings, lists, images, tables, and
                        task lists. Paste or drop images into the editor.
                      </p>
                      {nearContentLimit && (
                        <p
                          id="note-content-limit"
                          role="status"
                          className="font-medium text-amber-600 dark:text-amber-400"
                        >
                          Approaching the content limit.{" "}
                          <span aria-hidden="true">
                            {Math.max(0, remainingContentChars).toLocaleString()}{" "}
                            characters left.
                          </span>
                        </p>
                      )}
                    </div>
                    <p data-note-length className="tabular-nums">
                      {wordCount} word{wordCount === 1 ? "" : "s"} ·{" "}
                      {form.content.length.toLocaleString()}/
                      {MAX_NOTE_CONTENT_LENGTH.toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                <kbd className="font-sans">Ctrl/Cmd + S</kbd> to save ·{" "}
                <kbd className="font-sans">Esc</kbd> to close · drafts save
                automatically
              </p>
              </form>
            </ScrollSlider>
        </section>

        <LinkDialog
          open={Boolean(linkDialog)}
          initialLabel={linkDialog?.label ?? ""}
          onInsert={insertLink}
          onClose={() => setLinkDialog(null)}
        />

        {editingNote && (
          <>
            <NoteHistory
              key={`editor-${editingNote.id}`}
              noteId={editingNote.id}
              noteTitle={editingNote.title}
              currentNote={editingNote}
              open={historyOpen}
              onOpenChange={setHistoryOpen}
              trigger={false}
              returnFocusRef={editorHistoryButtonRef}
              onRestored={restoreEditorFromHistory}
              onRestoreDraft={loadRevisionIntoDraft}
            />
            <ShareNote
              key={`editor-share-${editingNote.id}`}
              noteId={editingNote.id}
              noteTitle={editingNote.title}
              initialActive={shareActive}
              initialExpiresAt={shareExpiresAt}
              open={shareOpen}
              onOpenChange={setShareOpen}
              trigger={false}
              returnFocusRef={editorShareButtonRef}
              anchorRef={editorShareButtonRef}
            />
          </>
        )}

        <Button
          ref={drawerToggleRef}
          type="button"
          aria-expanded={drawerOpen}
          aria-controls="note-drawer"
          onClick={() => (drawerOpen ? closeDrawer() : openDrawer())}
          className="pointer-events-auto h-11 gap-2.5 rounded-full bg-surface-accent px-6 text-[15px] text-surface-accent-foreground shadow-lg transition-transform hover:bg-surface-accent/90 active:scale-[0.98] motion-reduce:transition-none"
        >
          {drawerOpen ? (
            <ChevronDownIcon className="size-5" aria-hidden />
          ) : editingId || formHasContent ? (
            <PencilIcon className="size-5" aria-hidden />
          ) : (
            <PlusIcon className="size-5" aria-hidden />
          )}
          {drawerOpen
            ? "Close editor"
            : editingId || formHasContent
              ? "Continue note"
              : "New note"}
          {!drawerOpen && (
            <ChevronUpIcon className="size-5 opacity-60" aria-hidden />
          )}
        </Button>
      </div>
    </main>
  );
}
