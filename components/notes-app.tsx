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
  EllipsisIcon,
  ImagePlusIcon,
  LogOutIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  TagsIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { AppearanceControls } from "@/components/appearance-controls";
import { CommandPalette } from "@/components/command-palette";
import { MarkdownPreview } from "@/components/markdown-preview";
import { NoteCardActions } from "@/components/note-card-actions";
import { NotePreview } from "@/components/note-preview";
import { NotePropertiesPanel } from "@/components/note-properties-panel";
import { NotebookManager } from "@/components/notebook-manager";
import { ShortcutsHelp } from "@/components/shortcuts-help";
import { TagManager } from "@/components/tag-manager";
import { ViewSwitcher } from "@/components/view-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { signOut } from "@/lib/auth-client";
import {
  PRIORITIES,
  TASK_STATUSES,
  formatDueLabel,
  isCompletedTask,
  isReservedPropertyTag,
  isTaskNote,
  localDateTimeValue,
  readNoteProperties,
  visibleTags,
  writePropertyTags,
  type NotePropertyPatch,
  type Priority,
  type TaskStatus,
} from "@/lib/note-properties";
import { beginMutation, endMutation } from "@/lib/mutations";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  extractImageIds,
  imageUrl,
  stripImageReferences,
  type NoteImageMeta,
} from "@/lib/images-shared";
import {
  NOTES_DRAFT_KEY,
  UNORGANIZED_NOTEBOOK,
  countWords,
  formatRelativeDate,
  notebookFilterValue,
  type BulkAction,
  type BulkNotesResponse,
  type Note,
  type NoteSort,
  type Notebook,
  type NotebookMutationResponse,
  type NotebooksResponse,
  type NotesPageResponse,
  type TagEditResponse,
} from "@/lib/notes-shared";
import {
  applyTagEdit as rewriteTags,
  sameTag,
  tagKey,
  type TagEditMode,
} from "@/lib/tag-manager";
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
  groupViewNotes,
  sortViewNotes,
} from "@/lib/view-filters";
import {
  VIEW_KIND_LABELS,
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
  initialNextCursor: string | null;
};

type FormState = {
  title: string;
  content: string;
  tags: string;
  propertyTags: string[];
  notebookId: string | null;
};

type Draft = FormState & {
  editingId: string | null;
};

type Toast = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

type EditorMode = "write" | "preview" | "split";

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
const GRID_XS_BREAKPOINT = 360;
const GRID_MD_BREAKPOINT = 768;
const GRID_XL_BREAKPOINT = 1280;
const VIRTUAL_OVERSCAN_ROWS = 3;
// 24rem card + a 1rem row gutter. The virtualizer measures each row after mount,
// but a close estimate keeps the first paint steady while cards hydrate.
const NOTE_ROW_ESTIMATE = 400;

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

const VIEW_API_SORTS: Record<ViewSort, NoteSort> = {
  pinned: "pinned",
  updated: "updated",
  created: "created",
  title: "title",
  due: "updated",
  priority: "updated",
  status: "updated",
};

function readApiError(data: unknown, fallback: string) {
  if (data && typeof data === "object" && "error" in data) {
    const message = (data as { error?: unknown }).error;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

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
  const reserved = writePropertyTags(form.propertyTags, {});
  const seen = new Set(reserved.map(tagKey));
  const tags = [...reserved];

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
  initialNextCursor,
}: NotesAppProps) {
  const router = useRouter();
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [availableTags, setAvailableTags] = useState<string[]>(initialTags);
  const [notebooks, setNotebooks] = useState<Notebook[]>(initialNotebooks);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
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
  const [previewNoteId, setPreviewNoteId] = useState<string | null>(null);
  const [previewAnchor, setPreviewAnchor] = useState<HTMLElement | null>(null);
  const [previewAutoFocus, setPreviewAutoFocus] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkTag, setBulkTag] = useState("");
  const [bulkNotebook, setBulkNotebook] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftSaved, setDraftSaved] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [removingImageId, setRemovingImageId] = useState<string | null>(null);
  const [imageDragActive, setImageDragActive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [tagManagerBusy, setTagManagerBusy] = useState(false);
  const [tagManagerError, setTagManagerError] = useState<string | null>(null);
  const [notebookManagerOpen, setNotebookManagerOpen] = useState(false);
  const [notebookManagerBusy, setNotebookManagerBusy] = useState(false);
  const [notebookManagerError, setNotebookManagerError] = useState<string | null>(
    null,
  );
  const [slashQuery, setSlashQuery] = useState<SlashQuery | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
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
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLElement>(null);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const deleteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const bulkDeleteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const toastActionRef = useRef<HTMLButtonElement>(null);
  const toastReturnFocusRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const previewOpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressPreviewFocusRef = useRef(false);
  const actionsTriggerRef = useRef<HTMLElement | null>(null);
  const actionsOpenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionsCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const mutationVersionRef = useRef(0);
  const pinRequestsRef = useRef(new Map<string, number>());
  const hasMounted = useRef(false);
  const slashListId = useId();
  const taskGroupId = useId();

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
    setToast(null);
  }, []);

  const dismissToast = hideToast;

  const showToast = useCallback(
    (next: Toast) => {
      if (toastTimer.current) clearTimeout(toastTimer.current);

      toastReturnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setToast(next);
      toastTimer.current = setTimeout(hideToast, TOAST_DURATION_MS);
    },
    [hideToast],
  );

  const openTagManager = useCallback(() => {
    setTagManagerError(null);
    setTagManagerOpen(true);
  }, []);

  const openNotebookManager = useCallback(() => {
    setNotebookManagerError(null);
    setNotebookManagerOpen(true);
  }, []);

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

  const closePreview = useCallback(() => {
    clearPreviewTimers();
    setPreviewNoteId(null);
    setPreviewAnchor(null);
    setPreviewAutoFocus(false);
  }, [clearPreviewTimers]);

  const openPreview = useCallback(
    (note: Note, anchor: HTMLElement, autoFocus = false) => {
      clearPreviewTimers();
      if (drawerOpen) return;
      setPreviewAnchor(anchor);
      setPreviewNoteId(note.id);
      setPreviewAutoFocus(autoFocus);
    },
    [clearPreviewTimers, drawerOpen],
  );

  const schedulePreviewOpen = useCallback(
    (note: Note, anchor: HTMLElement) => {
      clearPreviewTimers();
      if (drawerOpen) return;
      previewOpenTimer.current = setTimeout(() => {
        previewOpenTimer.current = null;
        setPreviewAnchor(anchor);
        setPreviewNoteId(note.id);
        setPreviewAutoFocus(false);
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
    }, 140);
  }, []);

  const returnFocusToPreview = useCallback(() => {
    suppressPreviewFocusRef.current = true;
    previewAnchor?.focus({ preventScroll: true });
    setTimeout(() => {
      suppressPreviewFocusRef.current = false;
    }, 0);
  }, [previewAnchor]);

  const clearActionsTimers = useCallback(() => {
    if (actionsOpenTimer.current) clearTimeout(actionsOpenTimer.current);
    if (actionsCloseTimer.current) clearTimeout(actionsCloseTimer.current);
    actionsOpenTimer.current = null;
    actionsCloseTimer.current = null;
  }, []);

  const closeActions = useCallback(() => {
    clearActionsTimers();
    setExpandedActionsId(null);
    setActionsAnchor(null);
    setActionsAutoFocus(false);
  }, [clearActionsTimers]);

  const showActions = useCallback(
    (note: Note, anchor: HTMLElement, autoFocus = false) => {
      clearActionsTimers();
      if (drawerOpen) return;
      setActionsAnchor(anchor);
      setExpandedActionsId(note.id);
      setActionsAutoFocus(autoFocus);
    },
    [clearActionsTimers, drawerOpen],
  );

  const scheduleActionsOpen = useCallback(
    (note: Note, anchor: HTMLElement) => {
      clearActionsTimers();
      if (drawerOpen) return;
      actionsOpenTimer.current = setTimeout(() => {
        actionsOpenTimer.current = null;
        setActionsAnchor(anchor);
        setExpandedActionsId(note.id);
        setActionsAutoFocus(false);
      }, 180);
    },
    [clearActionsTimers, drawerOpen],
  );

  const cancelActionsClose = useCallback(() => {
    if (actionsCloseTimer.current) {
      clearTimeout(actionsCloseTimer.current);
      actionsCloseTimer.current = null;
    }
  }, []);

  const scheduleActionsClose = useCallback(() => {
    if (actionsOpenTimer.current) {
      clearTimeout(actionsOpenTimer.current);
      actionsOpenTimer.current = null;
    }
    if (actionsCloseTimer.current) clearTimeout(actionsCloseTimer.current);
    actionsCloseTimer.current = setTimeout(() => {
      actionsCloseTimer.current = null;
      setExpandedActionsId(null);
      setActionsAnchor(null);
      setActionsAutoFocus(false);
    }, 140);
  }, []);

  const returnFocusToActions = useCallback(() => {
    const target = actionsTriggerRef.current ?? actionsAnchor;
    target?.focus({ preventScroll: true });
  }, [actionsAnchor]);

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

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    drawerToggleRef.current?.focus();
  }, []);

  const markDraftDirty = useCallback(() => setDraftSaved(false), []);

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

  // Restore an in-progress note after a refresh.
  useEffect(() => {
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
          };
        }
      }
    } catch {
      clearDraft();
    }

    queueMicrotask(() => {
      if (restored) {
        setForm({
          title: restored.title,
          content: restored.content,
          tags: restored.tags,
          propertyTags: restored.propertyTags,
          notebookId: restored.notebookId,
        });
        setEditingId(restored.editingId);
        setDrawerOpen(true);
        setDraftSaved(true);
      }
      setDraftReady(true);
    });
  }, [clearDraft]);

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
          const draft: Draft = { ...form, editingId };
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
  }, [form, editingId, draftReady]);

  useEffect(() => {
    return () => {
      // Do not cancel pending deletes on unmount: navigating away during the
      // undo window would leave "deleted" notes behind on the server.
      if (toastTimer.current) clearTimeout(toastTimer.current);
      clearPreviewTimers();
      clearActionsTimers();
    };
  }, [clearPreviewTimers, clearActionsTimers]);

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
  const slashOptions = useMemo(
    () => (slashQuery ? filterSlashCommands(slashQuery.query) : []),
    [slashQuery],
  );

  const visibleNotes = useMemo(() => {
    const base = pinnedOnly
      ? notes.filter((note) => note.pinned)
      : notes;
    return sortViewNotes(filterViewNotes(base, viewState.filters), viewState.sort);
  }, [notes, pinnedOnly, viewState.filters, viewState.sort]);
  const taskNotes = useMemo(
    () => visibleNotes.filter((note) => isTaskNote(note.tags)),
    [visibleNotes],
  );
  const taskGroups = useMemo(
    () => groupViewNotes(taskNotes, viewState.groupBy, notebooks),
    [notebooks, taskNotes, viewState.groupBy],
  );
  const rowCount = Math.ceil(visibleNotes.length / gridColumns);

  const virtualizer = useWindowVirtualizer<HTMLDivElement>({
    count: rowCount,
    enabled: gridReady && rowCount > 0,
    overscan: VIRTUAL_OVERSCAN_ROWS,
    scrollMargin: gridScrollMargin,
    estimateSize: () => NOTE_ROW_ESTIMATE,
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
    (kind: ViewKind) => setWorkspaceViewKind(kind),
    [setWorkspaceViewKind],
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
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error ?? "Could not load notes.");
        }

        const data = (await response.json()) as NotesPageResponse;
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

  const applyTagEdit = useCallback(
    async (mode: TagEditMode, source: string, target: string) => {
      const mutationId = beginMutation(
        mode === "rename" ? "rename tag" : "merge tags",
      );
      setTagManagerBusy(true);
      setTagManagerError(null);

      try {
        const response = await fetch("/api/notes/tags", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, source, target }),
        });

        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error ?? "Could not update the tag.");
        }

        const data = (await response.json()) as TagEditResponse;
        mutationVersionRef.current += 1;

        setAvailableTags(data.tags);
        setActiveTags((current) =>
          Array.from(
            new Set(
              current.map((tag) => (sameTag(tag, source) ? target : tag)),
            ),
          ),
        );
        setNotes((current) =>
          current.map((note) => ({
            ...note,
            tags: rewriteTags(note.tags, source, target),
          })),
        );
        setForm((current) => ({
          ...current,
          tags: parseTags(
            rewriteTags(parseTags(current.tags), source, target).join(", "),
          ).join(", "),
        }));
        setBulkTag((current) => (sameTag(current, source) ? target : current));
        setTagManagerOpen(false);

        showToast({
          message: `Tag ${mode === "rename" ? "renamed" : "merged"} — ${data.updated} note${data.updated === 1 ? "" : "s"} updated.`,
        });
      } catch (err) {
        setTagManagerError(
          err instanceof Error ? err.message : "Could not update the tag.",
        );
      } finally {
        endMutation(mutationId);
        setTagManagerBusy(false);
      }
    },
    [setActiveTags, showToast],
  );

  const runNotebookMutation = useCallback(
    async (
      request: () => Promise<Response>,
      fallback: string,
      onSuccess: (data: NotebookMutationResponse | NotebooksResponse) => void,
    ) => {
      const mutationId = beginMutation("update notebooks");
      setNotebookManagerBusy(true);
      setNotebookManagerError(null);

      try {
        const response = await request();
        const data = (await response.json().catch(() => ({}))) as
          | (Partial<NotebookMutationResponse> & { error?: string })
          | (Partial<NotebooksResponse> & { error?: string });

        if (!response.ok) {
          throw new Error(readApiError(data, fallback));
        }
        if (!Array.isArray(data.notebooks)) {
          throw new Error("The notebook list was incomplete.");
        }

        onSuccess(data as NotebookMutationResponse | NotebooksResponse);
      } catch (err) {
        setNotebookManagerError(
          err instanceof Error ? err.message : fallback,
        );
      } finally {
        endMutation(mutationId);
        setNotebookManagerBusy(false);
      }
    },
    [],
  );

  const createNotebookAction = useCallback(
    (name: string) => {
      void runNotebookMutation(
        () =>
          fetch("/api/notebooks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          }),
        "Could not create the notebook.",
        (data) => {
          setNotebooks(data.notebooks);
          showToast({ message: `Notebook “${name}” created.` });
        },
      );
    },
    [runNotebookMutation, showToast],
  );

  const renameNotebookAction = useCallback(
    (id: string, name: string) => {
      void runNotebookMutation(
        () =>
          fetch(`/api/notebooks/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          }),
        "Could not rename the notebook.",
        (data) => {
          setNotebooks(data.notebooks);
          showToast({ message: `Notebook renamed to “${name}”.` });
        },
      );
    },
    [runNotebookMutation, showToast],
  );

  const deleteNotebookAction = useCallback(
    (id: string) => {
      const name = notebooksById.get(id)?.name ?? "Notebook";
      void runNotebookMutation(
        () => fetch(`/api/notebooks/${id}`, { method: "DELETE" }),
        "Could not delete the notebook.",
        (data) => {
          setNotebooks(data.notebooks);
          setNotes((current) =>
            current.map((note) =>
              note.notebookId === id ? { ...note, notebookId: null } : note,
            ),
          );
          setActiveNotebook((current) => (current === id ? "" : current));
          if (form.notebookId === id) {
            setForm((current) => ({ ...current, notebookId: null }));
          }
          showToast({
            message: `Notebook “${name}” deleted. Its notes are now Unorganized.`,
          });
        },
      );
    },
    [
      form.notebookId,
      notebooksById,
      runNotebookMutation,
      setActiveNotebook,
      showToast,
    ],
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
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error ?? "Could not save the note.");
      }

      const saved = (await response.json()) as Note;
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
      setForm(emptyForm);
      setEditingId(null);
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
    setSlashQuery(findSlashQuery(value, caret));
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

      const result = formatSelection(
        form.content,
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
    [form.content, markDraftDirty],
  );

  const applyLineFormat = useCallback(
    (prefix: string) => {
      const textarea = contentRef.current;
      if (!textarea) return;

      const result = formatLines(
        form.content,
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
    [form.content, markDraftDirty],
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
            markdown.push(`![${image.name}](${image.url})`);
          } catch (err) {
            showToast({
              message: err instanceof Error ? err.message : `Could not upload ${file.name}.`,
            });
          }
        }

        if (markdown.length > 0) insertIntoContent(markdown.join("\n"));
      } finally {
        setUploadingImage(false);
        if (imageInputRef.current) imageInputRef.current.value = "";
      }
    },
    [insertIntoContent, showToast],
  );

  const removeEditorImage = useCallback(
    async (id: string) => {
      if (removingImageId) return;

      setRemovingImageId(id);
      setError(null);

      try {
        const response = await fetch(`/api/images/${id}`, { method: "DELETE" });

        if (!response.ok) throw new Error("Could not remove the image.");

        markDraftDirty();
        setForm((current) => ({
          ...current,
          content: stripImageReferences(current.content, id),
        }));
        showToast({ message: "Image removed." });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not remove the image.");
      } finally {
        setRemovingImageId(null);
      }
    },
    [markDraftDirty, removingImageId, showToast],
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
      setEditingId(note.id);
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

  const cancelEditing = useCallback(() => {
    setEditingId(null);
    setForm(emptyForm);
    setEditorMode("write");
    clearDraft();
    setDraftSaved(true);
    closeDrawer();
  }, [clearDraft, closeDrawer]);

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

        const saved = (await response.json()) as Note;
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

        const saved = (await response.json()) as Note;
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

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selected) => selected !== id)
        : [...current, id],
    );
  }, []);

  const selectAllVisible = useCallback(() => {
    const visibleIds = visibleNotes.map((note) => note.id);
    const allSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedIds.includes(id));

    setSelectedIds((current) =>
      allSelected
        ? []
        : Array.from(new Set([...current, ...visibleIds])),
    );
  }, [selectedIds, visibleNotes]);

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

      if (
        (action === "addTag" || action === "removeTag") &&
        !normalizedTag
      ) {
        return;
      }

      if (action === "moveToNotebook" && !targetNotebookId) {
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
          notebookId?: string | null;
        } = {
          ids,
          action,
        };
        if (normalizedTag) body.tag = normalizedTag;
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
          const data = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error ?? "Could not update the selected notes.");
        }

        const data = (await response.json()) as BulkNotesResponse;
        mutationVersionRef.current += 1;
        setNotes((current) => mergeNotes(current, data.notes, sort));
        setAvailableTags(data.tags);
        setNotebooks(data.notebooks);
        setSelectedIds([]);
        setBulkTag("");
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

        const data = (await response.json()) as BulkNotesResponse;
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
      if (editingId === note.id) cancelEditing();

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
    [notes, editingId, cancelEditing, sort, showToast, dismissToast],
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
      if (
        document.querySelector(
          "[data-shortcuts-dialog], [data-command-palette], [data-tag-manager]",
        )
      ) {
        return;
      }

      if (modifier && key === "k") {
        event.preventDefault();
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
        if (
          editingId ||
          form.title ||
          form.content ||
          form.tags ||
          form.propertyTags.length > 0
        ) {
          cancelEditing();
        } else {
          closeDrawer();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen, editingId, form, persistNote, cancelEditing, closeDrawer]);

  useEffect(() => {
    if (!drawerOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (editorRef.current?.contains(target)) return;
      if (drawerToggleRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest(
          "[data-note-preview], [data-note-card-actions], [data-shortcuts-dialog], [data-command-palette], [data-tag-manager], [role='status'], [role='alertdialog']",
        )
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
    active: drawerOpen && !paletteOpen && !tagManagerOpen,
  });

  const formHasContent = Boolean(
    form.title || form.content || form.tags || form.propertyTags.length > 0,
  );
  const editorImageIds = useMemo(
    () => extractImageIds(form.content),
    [form.content],
  );
  const wordCount = countWords(form.content);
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
    viewState.kind === "tasks" && !hasFilters
      ? "No tasks yet"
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
    viewState.kind === "tasks" && !hasFilters
      ? "Open a note, turn on Task, and set a status to see it here."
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
      {hasFilters ? (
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
  const allVisibleSelected =
    visibleNotes.length > 0 &&
    visibleNotes.every((note) => selectedIds.includes(note.id));

  function renderTaskRow(note: Note) {
    const properties = readNoteProperties(note.tags);
    const completed = isCompletedTask(properties);
    const dueLabel = formatDueLabel(properties.due);
    const selectClass =
      "h-9 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";
    const dateClass =
      "h-11 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";

    return (
      <li
        key={note.id}
        data-task-row=""
        className="flex flex-col gap-3 rounded-xl border bg-card/70 p-3 sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <input
            type="checkbox"
            checked={completed}
            aria-label={`Mark ${note.title || "Untitled note"} ${completed ? "not complete" : "complete"}`}
            onChange={(event) => {
              const checked = event.target.checked;
              const patch: NotePropertyPatch = {
                completedAt: checked ? localDateTimeValue() : null,
              };
              if (checked) patch.status = "done";
              else if (properties.status === "done") patch.status = "todo";
              void updateTaskProperty(note, patch);
            }}
            className="mt-0.5 size-5 shrink-0 accent-[var(--surface-accent)]"
          />
          <div className="min-w-0">
            <Link
              href={`/notes/${note.id}`}
              className="line-clamp-2 break-words text-sm font-semibold hover:text-surface-accent focus-visible:underline"
            >
              {note.title}
            </Link>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {dueLabel ? `Due ${dueLabel}` : "No due date"}
              {completed ? " · Completed" : ""}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <select
            aria-label={`Status for ${note.title || "Untitled note"}`}
            value={properties.status ?? ""}
            onChange={(event) =>
              void updateTaskProperty(note, {
                status: (event.target.value || null) as TaskStatus | null,
              })
            }
            className={selectClass}
          >
            <option value="">No status</option>
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status === "todo"
                  ? "To do"
                  : status === "doing"
                    ? "In progress"
                    : status === "done"
                      ? "Done"
                      : "Canceled"}
              </option>
            ))}
          </select>
          <select
            aria-label={`Priority for ${note.title || "Untitled note"}`}
            value={properties.priority ?? ""}
            onChange={(event) =>
              void updateTaskProperty(note, {
                priority: (event.target.value || null) as Priority | null,
              })
            }
            className={selectClass}
          >
            <option value="">No priority</option>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {priority[0].toUpperCase()}{priority.slice(1)}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label={`Due date for ${note.title || "Untitled note"}`}
            value={properties.due?.value.slice(0, 10) ?? ""}
            onChange={(event) =>
              void updateTaskProperty(note, { due: event.target.value || null })
            }
            className={dateClass}
          />
        </div>
      </li>
    );
  }

  function renderNoteCard(note: Note) {
    const selected = selectedIds.includes(note.id);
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
    const badgeSlots = coverImageId
      ? note.pinned || notebookName
        ? 1
        : 2
      : notebookName
        ? 2
        : 3;
    const displayTags = visibleTags(note.tags);
    const badgeTags = displayTags.slice(0, badgeSlots);
    const hiddenTagCount = displayTags.length - badgeTags.length;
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
        onPointerEnter={(event) => {
          if (event.pointerType !== "mouse") return;
          closePreview();
          scheduleActionsOpen(note, event.currentTarget);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") {
            scheduleActionsClose();
          }
        }}
        onBlurCapture={(event) => {
          if (
            !event.currentTarget.contains(
              event.relatedTarget as Node | null,
            )
          ) {
            scheduleActionsClose();
          }
        }}
        className={cn(
          "group relative flex h-[24rem] min-w-0 flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 text-card-foreground shadow-sm transition duration-200 ease-out hover:-translate-y-0.5 hover:border-surface-accent/40 hover:shadow-xl motion-reduce:transition-none motion-reduce:hover:translate-y-0",
          note.pinned && "ring-1 ring-surface-accent/30",
          selected && "ring-2 ring-surface-accent/50",
        )}
      >
        {coverImageId && (
          <div
            data-note-card-cover=""
            className="relative h-32 w-full shrink-0 overflow-hidden border-b bg-muted"
          >
            <Image
              src={imageUrl(coverImageId)}
              alt={`Image attached to ${note.title}`}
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
        )}

        <CardContent className="flex min-h-0 flex-1 flex-col p-0">
          <div data-note-card-body="" className="flex min-h-0 flex-1 flex-col p-4">
            <div
              data-note-card-badges=""
              className={cn(
                "flex min-w-0 items-center gap-1.5",
                coverImageId ? "flex-nowrap overflow-hidden" : "flex-wrap",
              )}
            >
              {notebookName && (
                <Badge
                  variant="outline"
                  className="min-w-0 max-w-[7rem] shrink-0 truncate rounded-full text-[11px]"
                >
                  <BookOpenIcon className="size-3 shrink-0" aria-hidden />
                  <span className="truncate">{notebookName}</span>
                </Badge>
              )}
              {note.pinned && (
                <Badge
                  variant="secondary"
                  className="shrink-0 rounded-full"
                >
                  <PinIcon className="size-3" aria-hidden />
                  Pinned
                </Badge>
              )}
              {badgeTags.map((tag) => (
                <Badge
                  key={tag}
                  variant="outline"
                  className={cn(
                    "min-w-0 truncate rounded-full text-[11px]",
                    coverImageId ? "max-w-[5.5rem]" : "max-w-[8.5rem]",
                  )}
                >
                  #{tag}
                </Badge>
              ))}
              {hiddenTagCount > 0 && (
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  +{hiddenTagCount}
                </span>
              )}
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
                      ({new Date(note.updatedAt).toLocaleString()})
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div
              data-note-card-excerpt=""
              className="relative mt-3 min-h-6 flex-1 overflow-hidden"
            >
              {preview ? (
                <MarkdownPreview
                  content={preview}
                  className="text-sm [&>blockquote]:line-clamp-2 [&>h1]:line-clamp-2 [&>h2]:line-clamp-2 [&>h3]:line-clamp-2 [&>ol]:line-clamp-3 [&>p]:line-clamp-4 [&>pre]:line-clamp-3 [&>ul]:line-clamp-3"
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

            <div
              data-note-card-footer=""
              className="mt-3 flex shrink-0 items-center gap-2 border-t pt-3"
            >
              <Link
                href={noteHref}
                {...previewLinkProps}
                className="inline-flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-surface-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BookOpenIcon className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">Open note</span>
              </Link>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  closePreview();
                  actionsTriggerRef.current = event.currentTarget;
                  const card = event.currentTarget.closest(
                    '[data-slot="card"]',
                  ) as HTMLElement | null;
                  if (card) showActions(note, card, true);
                }}
                aria-label={`Show actions for ${note.title || "Untitled note"}`}
                aria-haspopup="dialog"
                aria-expanded={actionsOpen}
                className={cn(
                  "relative z-30 inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border/70 bg-background/95 text-foreground shadow-sm backdrop-blur transition-opacity duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none",
                  "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100",
                  actionsOpen && "opacity-100",
                )}
              >
                <EllipsisIcon className="size-4" aria-hidden />
              </button>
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Open command palette"
              aria-keyshortcuts="Control+K Meta+K"
              onClick={() => setPaletteOpen(true)}
            >
              <SearchIcon aria-hidden />
              <span className="hidden sm:inline">Command palette</span>
            </Button>
            <ShortcutsHelp />
            <Button asChild variant="outline" size="sm">
              <Link href="/notes/trash" aria-label="Trash">
                <Trash2Icon aria-hidden />
                <span className="hidden sm:inline">Trash</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/settings" aria-label="Settings">
                <SettingsIcon aria-hidden />
                <span className="hidden sm:inline">Settings</span>
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Sign out"
              onClick={handleSignOut}
            >
              <LogOutIcon aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {viewState.kind !== "list" && viewState.kind !== "tasks" && (
          <div
            role="status"
            data-view-placeholder=""
            className="mb-6 rounded-xl border border-dashed bg-card/60 px-4 py-3 text-sm"
          >
            <p className="font-medium">
              {VIEW_KIND_LABELS[viewState.kind]} view is selected.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Layout rendering arrives in a later phase. Notes are still shown
              as a list.
            </p>
          </div>
        )}

        <section className="space-y-4" aria-label="Your notes">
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

            <div
              className="flex max-h-32 flex-wrap items-center gap-2 overflow-y-auto overscroll-contain rounded-lg sm:max-h-none sm:overflow-visible"
              role="group"
              aria-label="Filter notes"
            >
              <Button
                type="button"
                size="sm"
                variant={pinnedOnly ? "secondary" : "outline"}
                aria-label="Pinned only"
                aria-pressed={pinnedOnly}
                onClick={() => setPinnedOnly((current) => !current)}
              >
                <PinIcon aria-hidden />
                Pinned only
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Manage tags"
                onClick={openTagManager}
              >
                <TagsIcon aria-hidden />
                Manage tags
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Manage notebooks"
                onClick={openNotebookManager}
                className="min-h-11 md:min-h-0"
              >
                <BookOpenIcon aria-hidden />
                Notebooks
              </Button>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <Button
                type="button"
                size="sm"
                variant={activeNotebookFilter ? "outline" : "secondary"}
                aria-label="All notebooks"
                aria-pressed={!activeNotebookFilter}
                onClick={() => setActiveNotebook("")}
                className="min-h-11 md:min-h-0"
              >
                All notebooks
              </Button>
              <Button
                type="button"
                size="sm"
                variant={
                  activeNotebookFilter === UNORGANIZED_NOTEBOOK
                    ? "secondary"
                    : "outline"
                }
                aria-label="Filter by Unorganized"
                aria-pressed={activeNotebookFilter === UNORGANIZED_NOTEBOOK}
                onClick={() => setActiveNotebook(UNORGANIZED_NOTEBOOK)}
                className="min-h-11 rounded-full md:min-h-0"
              >
                Unorganized
              </Button>
              {notebooks.map((notebook) => {
                const active = activeNotebookFilter === notebook.id;

                return (
                  <Button
                    key={notebook.id}
                    type="button"
                    size="sm"
                    variant={active ? "secondary" : "outline"}
                    aria-label={`Filter by notebook ${notebook.name}`}
                    aria-pressed={active}
                    onClick={() => setActiveNotebook(notebook.id)}
                    className="min-h-11 rounded-full md:min-h-0"
                  >
                    {notebook.name}
                  </Button>
                );
              })}
              {visibleAvailableTags.length > 0 && (
                <>
                  <span
                    className="mx-1 h-5 w-px bg-border"
                    aria-hidden
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant={effectiveTags.length === 0 ? "secondary" : "outline"}
                    aria-label="All tags"
                    aria-pressed={effectiveTags.length === 0}
                    onClick={() => setActiveTags([])}
                  >
                    All tags
                  </Button>
                  {visibleAvailableTags.map((tag) => {
                    const active = effectiveTags.includes(tag);

                    return (
                      <Button
                        key={tag}
                        type="button"
                        size="sm"
                        variant={active ? "secondary" : "outline"}
                        aria-label={`Filter by tag ${tag}`}
                        aria-pressed={active}
                        onClick={() =>
                          setActiveTags((current) =>
                            current.includes(tag)
                              ? current.filter((item) => item !== tag)
                              : [...current, tag],
                          )
                        }
                        className="rounded-full"
                      >
                        #{tag}
                      </Button>
                    );
                  })}
                </>
              )}
            </div>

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
                <select
                  id="note-sort"
                  value={viewState.sort}
                  onChange={(event) => setViewSort(event.target.value as ViewSort)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {VIEW_SORTS.map((option) => (
                    <option key={option} value={option}>
                      {VIEW_SORT_LABELS[option]}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={selectAllVisible}
                  disabled={visibleNotes.length === 0}
                  aria-pressed={allVisibleSelected}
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
                <select
                  id="bulk-notebook"
                  value={bulkNotebook}
                  onChange={(event) => setBulkNotebook(event.target.value)}
                  aria-label="Notebook for selected notes"
                  className="h-11 rounded-md border border-input bg-background px-2 text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9"
                >
                  <option value="">Choose...</option>
                  <option value={UNORGANIZED_NOTEBOOK}>Unorganized</option>
                  {notebooks.map((notebook) => (
                    <option key={notebook.id} value={notebook.id}>
                      {notebook.name}
                    </option>
                  ))}
                </select>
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
                <TagsIcon className="size-3.5 text-muted-foreground" aria-hidden />
                <Input
                  value={bulkTag}
                  onChange={(event) => setBulkTag(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void runBulkAction("addTag");
                    }
                  }}
                  aria-label="Tag for selected notes"
                  placeholder="tag"
                  className="h-8 w-24 text-xs"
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
                className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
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
            ) : visibleNotes.length === 0 ? (
              emptyState
            ) : !gridReady ? (
                <div className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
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
                      className="absolute left-0 top-0 grid w-full grid-cols-1 gap-4 pb-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4"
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
          note={actionsNote}
          anchor={actionsAnchor}
          onClose={closeActions}
          onCancelClose={cancelActionsClose}
          onEdit={startEditing}
          onTogglePin={(note) => void togglePin(note)}
          onDelete={deleteNote}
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
        onClose={() => setPaletteOpen(false)}
        onNewNote={openDrawer}
        onSaveNote={() => void persistNote()}
        onManageTags={openTagManager}
        onManageNotebooks={openNotebookManager}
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
      />

      <TagManager
        open={tagManagerOpen}
        tags={visibleAvailableTags}
        busy={tagManagerBusy}
        error={tagManagerError}
        onClose={() => setTagManagerOpen(false)}
        onApply={(mode, source, target) => void applyTagEdit(mode, source, target)}
      />

      <NotebookManager
        open={notebookManagerOpen}
        notebooks={notebooks}
        busy={notebookManagerBusy}
        error={notebookManagerError}
        onClose={() => setNotebookManagerOpen(false)}
        onCreate={createNotebookAction}
        onRename={renameNotebookAction}
        onDelete={deleteNotebookAction}
      />

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-3 pb-[calc(1rem+var(--safe-bottom))] pr-[calc(1rem+var(--safe-right))] pl-[calc(1rem+var(--safe-left))]">
        {toast && (
          <div
            ref={toastRef}
            role={toast.actionLabel ? "alertdialog" : "status"}
            aria-live={toast.actionLabel ? undefined : "polite"}
            aria-label={toast.actionLabel ? toast.message : undefined}
            aria-atomic="true"
            className="note-toast-enter pointer-events-auto flex w-[min(92vw,28rem)] items-center gap-3 rounded-xl border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-xl"
          >
            <span className="flex-1">{toast.message}</span>
            {toast.actionLabel && (
              <Button
                ref={toastActionRef}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => toast.onAction?.()}
                className="text-surface-accent"
              >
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
                <span
                  role="status"
                  aria-live="polite"
                  className="truncate text-[11px] text-muted-foreground"
                >
                  {draftStatusLabel}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Collapse editor"
                onClick={closeDrawer}
                className="size-7"
              >
                <ChevronDownIcon className="size-4" />
              </Button>
            </div>
          </div>

            <form
              onSubmit={handleFormSubmit}
              aria-busy={saving}
              className="overflow-y-auto overscroll-contain p-4"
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

                  <div className="space-y-1">
                    <Label htmlFor="note-tags">Tags</Label>
                    <Input
                      id="note-tags"
                      value={form.tags}
                      onChange={(event) => {
                        markDraftDirty();
                        setForm((current) => ({
                          ...current,
                          tags: event.target.value,
                        }));
                      }}
                      placeholder="work, ideas, reading"
                      aria-describedby="note-tags-help"
                    />
                    <p id="note-tags-help" className="text-xs text-muted-foreground">
                      Comma separated, up to 10 tags. Properties are managed
                      below.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="note-notebook">Notebook</Label>
                    <select
                      id="note-notebook"
                      value={form.notebookId ?? ""}
                      onChange={(event) => {
                        markDraftDirty();
                        setForm((current) => ({
                          ...current,
                          notebookId: event.target.value || null,
                        }));
                      }}
                      className="h-11 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-9"
                    >
                      <option value="">Unorganized</option>
                      {notebooks.map((notebook) => (
                        <option key={notebook.id} value={notebook.id}>
                          {notebook.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <NotePropertiesPanel
                    tags={form.propertyTags}
                    disabled={saving}
                    onChange={(next) => {
                      markDraftDirty();
                      setForm((current) => ({
                        ...current,
                        propertyTags: writePropertyTags(next, {}),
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
                        onClick={cancelEditing}
                      >
                        {editingId ? "Cancel" : "Clear"}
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
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        multiple
                        className="hidden"
                        tabIndex={-1}
                        onChange={(event) => {
                          const files = Array.from(event.target.files ?? []);
                          if (files.length > 0) void uploadImageFiles(files);
                        }}
                      />
                      <select
                        aria-label="Insert template"
                        value=""
                        onChange={(event) => applyTemplate(event.target.value)}
                        className="h-7 rounded-md border border-input bg-background px-2 text-[11px]"
                      >
                        <option value="">Template...</option>
                        {NOTE_TEMPLATES.map((template) => (
                          <option
                            key={template.id}
                            value={template.id}
                            aria-label={`${template.label}: ${template.description}`}
                          >
                            {template.label}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => imageInputRef.current?.click()}
                        disabled={uploadingImage}
                        className="h-7 px-2 text-[11px]"
                      >
                        <ImagePlusIcon className="size-3.5" aria-hidden />
                        {uploadingImage ? "Uploading..." : "Image"}
                      </Button>
                      <div
                        role="group"
                        aria-label="Editor mode"
                        className="flex rounded-md border p-0.5"
                      >
                        {(["write", "preview", "split"] as const).map((mode) => (
                          <Button
                            key={mode}
                            type="button"
                            size="sm"
                            variant={editorMode === mode ? "secondary" : "ghost"}
                            aria-pressed={editorMode === mode}
                            onClick={() => setEditorMode(mode)}
                            className="h-6 px-2 text-[11px]"
                          >
                            {mode === "write"
                              ? "Write"
                              : mode === "preview"
                                ? "Preview"
                                : "Split"}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div
                    className={cn(
                      "grid gap-3",
                      editorMode === "split" && "lg:grid-cols-2",
                    )}
                  >
                    {editorMode !== "preview" && (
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
                            aria-label={action.label}
                            title={action.label}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => handleFormatAction(action)}
                            className={cn(
                              "h-6 px-2 text-[11px]",
                              action.textClass,
                            )}
                          >
                            {action.text}
                          </Button>
                        ))}
                      </div>
                    )}

                    {editorMode !== "preview" && slashQuery && slashOptions.length > 0 && (
                      <div className="rounded-lg border bg-popover p-1 shadow-lg">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Slash commands
                        </p>
                        <div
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
                        </div>
                      </div>
                    )}

                    {editorMode !== "preview" && (
                      <Textarea
                        ref={contentRef}
                        id="note-content"
                        value={form.content}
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
                        onKeyDown={(event) => {
                          if (event.key === "Escape" && slashQuery) {
                            event.preventDefault();
                            event.stopPropagation();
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
                    )}

                    {editorMode !== "write" && (
                      <div
                        className={cn(
                          "rounded-lg border bg-background/50 p-3",
                          editorMode === "preview" && "min-h-52",
                        )}
                      >
                        {editorMode === "split" && (
                          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Preview
                          </p>
                        )}
                        <MarkdownPreview
                          content={form.content}
                          className="max-h-56 overflow-auto [&_code]:font-sans [&_pre]:font-sans"
                        />
                      </div>
                    )}
                  </div>

                  {editorImageIds.length > 0 && (
                    <div className="rounded-lg border bg-background/40 p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Attached images · {editorImageIds.length}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {editorImageIds.map((id) => (
                          <div
                            key={id}
                            className="group relative overflow-hidden rounded-lg border bg-muted"
                          >
                            <Image
                              src={imageUrl(id)}
                              alt="Attached image"
                              width={64}
                              height={64}
                              unoptimized
                              className="size-16 object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => void removeEditorImage(id)}
                              disabled={removingImageId === id}
                              aria-label="Remove attached image"
                              className="touch-remove-control absolute inset-x-0 bottom-0 bg-background/90 py-0.5 text-[10px] font-medium text-destructive opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none disabled:opacity-100"
                            >
                              {removingImageId === id ? "..." : "Remove"}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <p>
                      Markdown supported — headings, lists, images, tables, and
                      task lists. Paste or drop images into the editor.
                    </p>
                    <p className="tabular-nums" aria-live="polite">
                      {wordCount} word{wordCount === 1 ? "" : "s"} ·{" "}
                      {form.content.length.toLocaleString()}/20,000
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                <kbd className="font-sans">Ctrl/Cmd + S</kbd> to save ·{" "}
                <kbd className="font-sans">Esc</kbd> to cancel · drafts save
                automatically
              </p>
            </form>
        </section>

        <Button
          ref={drawerToggleRef}
          type="button"
          aria-expanded={drawerOpen}
          aria-controls="note-drawer"
          onClick={() => (drawerOpen ? closeDrawer() : openDrawer())}
          className="pointer-events-auto rounded-full bg-surface-accent px-5 text-surface-accent-foreground shadow-lg transition-transform hover:bg-surface-accent/90 active:scale-[0.98] motion-reduce:transition-none"
        >
          {drawerOpen ? (
            <ChevronDownIcon aria-hidden />
          ) : editingId || formHasContent ? (
            <PencilIcon aria-hidden />
          ) : (
            <PlusIcon aria-hidden />
          )}
          {drawerOpen
            ? "Close editor"
            : editingId || formHasContent
              ? "Continue note"
              : "New note"}
          {!drawerOpen && <ChevronUpIcon className="opacity-60" aria-hidden />}
        </Button>
      </div>
    </main>
  );
}
