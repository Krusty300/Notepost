"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BookOpenIcon,
  CopyIcon,
  HistoryIcon,
  PinIcon,
  Share2Icon,
  TagsIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";

import { LinkDialog } from "@/components/link-dialog";
import { MarkdownPreview } from "@/components/markdown-preview";
import { useOrganizationUI } from "@/components/organization/organization-provider";
import { NoteEditorControls, type EditorMode } from "@/components/note-editor-controls";
import { NoteHistory } from "@/components/note-history";
import { useNoteDetailPanelClose } from "@/components/note-detail-panel";
import { NotePropertiesPanel } from "@/components/note-properties-panel";
import { ShareNote } from "@/components/share-note";
import { TagPicker } from "@/components/tag-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { Textarea } from "@/components/ui/textarea";
import {
  noteResponseSchema,
  notesPageResponseSchema,
  readApiError,
  readApiJson,
  shareResponseSchema,
} from "@/lib/api-response";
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
  type ImageReferenceSpan,
} from "@/lib/images-shared";
import {
  NOTES_REFRESH_EVENT,
  dispatchNoteUpdated,
  type OrganizationRefreshDetail,
} from "@/lib/note-events";
import { NOTE_KINDS } from "@/lib/note-kinds";
import {
  isReservedPropertyTag,
  noteKindTag,
  resolveNoteKind,
  visibleTags,
  writePropertyTags,
  type NoteKind,
} from "@/lib/note-properties";
import {
  MAX_NOTE_CONTENT_LENGTH,
  NOTES_DRAFT_KEY,
  countWords,
  type Note,
  type NoteRevision,
  type Notebook,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";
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
import { parseTagInput, tagKey } from "@/lib/tag-manager";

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

type EditorDraft = FormState & {
  editingId: string | null;
  kind?: NoteKind | null;
  updatedAt?: string | null;
  stagedImageRemovals?: StagedImageRemoval[];
};

type RecoveredDraft =
  | { kind: "recovered" }
  | { kind: "changed"; note: Note }
  | { kind: "deleted" };

type SaveState = "draft" | "saving" | "saved" | "error" | "conflict" | "offline";

export type NoteEditorHandle = {
  flush: () => Promise<void>;
};

type NoteEditorSurfaceProps = {
  noteId?: string | null;
  draftNoteId?: string | null;
  initialKind?: NoteKind;
  initialNotebookId?: string | null;
  variant?: "panel" | "page";
  onClose?: () => void;
};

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

const EMPTY_FORM: FormState = {
  title: "",
  content: "",
  tags: "",
  propertyTags: [],
  notebookId: null,
};

function parseDraftTags(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return parseTagInput(value).filter(Boolean).slice(0, 10);
}

function readDraft(): EditorDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(NOTES_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EditorDraft>;
    if (
      typeof parsed.title !== "string" ||
      typeof parsed.content !== "string" ||
      typeof parsed.tags !== "string"
    ) {
      return null;
    }

    return {
      title: parsed.title,
      content: parsed.content,
      tags: parseDraftTags(parsed.tags).filter((tag) => !isReservedPropertyTag(tag)).join(", "),
      propertyTags: (Array.isArray(parsed.propertyTags)
        ? parsed.propertyTags
        : parseDraftTags(parsed.tags)
    )
      .filter(
        (tag): tag is string => typeof tag === "string" && isReservedPropertyTag(tag),
      )
      .slice(0, 10),
      notebookId: typeof parsed.notebookId === "string" ? parsed.notebookId : null,
      editingId: typeof parsed.editingId === "string" ? parsed.editingId : null,
      kind:
        typeof parsed.kind === "string" &&
        (NOTE_KINDS as readonly string[]).includes(parsed.kind)
          ? (parsed.kind as NoteKind)
          : null,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null,
      stagedImageRemovals: Array.isArray(parsed.stagedImageRemovals)
        ? parsed.stagedImageRemovals.filter((item): item is StagedImageRemoval => {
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
        : [],
    };
  } catch {
    return null;
  }
}

function clearDraft() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(NOTES_DRAFT_KEY);
  } catch {
    // Storage can be unavailable in private browsing.
  }
}

function writeDraft(draft: EditorDraft) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(NOTES_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Storage can be unavailable in private browsing.
  }
}

function draftKind(draft: EditorDraft) {
  return draft.kind ?? resolveNoteKind(draft.propertyTags);
}

/** A draft is only recoverable by the route that originally created it. */
function draftMatchesRoute(
  draft: EditorDraft,
  noteId: string | null | undefined,
  draftNoteId: string | null | undefined,
  initialKind: NoteKind | undefined,
) {
  if (noteId) return draft.editingId === noteId;
  if (draftNoteId) return draft.editingId === draftNoteId;
  if (draft.editingId) return false;
  return initialKind ? draftKind(draft) === initialKind : true;
}

function formFromNote(note: Note): FormState {
  const tags = visibleTags(note.tags);
  return {
    title: note.title,
    content: note.content,
    tags: Array.from(new Set(tags)).join(", "),
    propertyTags: writePropertyTags(
      note.tags.filter(isReservedPropertyTag),
      {},
    ),
    notebookId: note.notebookId,
  };
}

function mergeFormTags(form: FormState) {
  const withKind = writePropertyTags(form.propertyTags, {
    kind: resolveNoteKind(form.propertyTags),
  });
  const seen = new Set(withKind.map(tagKey));
  const tags = [...withKind];

  for (const tag of parseTagInput(form.tags)) {
    if (isReservedPropertyTag(tag) || seen.has(tagKey(tag))) continue;
    seen.add(tagKey(tag));
    tags.push(tag);
    if (tags.length === 10) break;
  }

  return tags;
}

function formKey(form: FormState) {
  return JSON.stringify({
    title: form.title,
    content: form.content,
    tags: form.tags,
    propertyTags: form.propertyTags,
    notebookId: form.notebookId,
  });
}

function hasFormContent(form: FormState) {
  return Boolean(
    form.title.trim() ||
      form.content.trim() ||
      form.tags.trim() ||
      form.propertyTags.length > 0,
  );
}

const SAVE_STATUS_LABELS: Record<SaveState, string> = {
  draft: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Save failed",
  conflict: "Conflict",
  offline: "Offline — saved on this device",
};

// The retired drawer can still be mounted behind an intercepted route, so the
// live editor uses its own field ids to keep labels attached to the open form.
const FIELD_IDS = {
  title: "note-editor-title",
  tags: "note-editor-tags",
  notebook: "note-editor-notebook",
  template: "note-editor-template",
  content: "note-editor-content",
  contentHelp: "note-editor-content-help",
  contentLimit: "note-editor-content-limit",
} as const;

export const NoteEditorSurface = forwardRef<NoteEditorHandle, NoteEditorSurfaceProps>(
  function NoteEditorSurface(
    {
      noteId,
      draftNoteId,
      initialKind,
      initialNotebookId = null,
      variant = "panel",
      onClose,
    },
    ref,
  ) {
    const router = useRouter();
    const panelClose = useNoteDetailPanelClose();
    const { open: openOrganization } = useOrganizationUI();
    const [form, setFormState] = useState<FormState>(() =>
      initialKind
        ? {
            ...EMPTY_FORM,
            propertyTags: [noteKindTag(initialKind)],
            notebookId: initialNotebookId,
          }
        : { ...EMPTY_FORM, notebookId: initialNotebookId },
    );
    const [activeNoteId, setActiveNoteId] = useState<string | null>(noteId ?? null);
    const [savedNote, setSavedNote] = useState<Note | null>(null);
    const [notebooks, setNotebooks] = useState<Notebook[]>([]);
    const [availableTags, setAvailableTags] = useState<string[]>([]);
    const [ready, setReady] = useState(false);
    const [saveState, setSaveState] = useState<SaveState>("draft");
    const [error, setError] = useState<string | null>(null);
    const [recoveredDraft, setRecoveredDraft] = useState<RecoveredDraft | null>(null);
    const [editorMode, setEditorMode] = useState<EditorMode>("write");
    const [uploadingImage, setUploadingImage] = useState(false);
    const [imageDragActive, setImageDragActive] = useState(false);
    const [stagedImageRemovals, setStagedImageRemovals] = useState<StagedImageRemoval[]>([]);
    const [slashQuery, setSlashQuery] = useState<SlashQuery | null>(null);
    const [slashIndex, setSlashIndex] = useState(0);
    const [linkDialog, setLinkDialog] = useState<{
      label: string;
      start: number;
      end: number;
    } | null>(null);
    const [shareOpen, setShareOpen] = useState(false);
    const [shareActive, setShareActive] = useState(false);
    const [shareExpiresAt, setShareExpiresAt] = useState<string | null>(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const titleRef = useRef<HTMLInputElement>(null);
    const contentRef = useRef<HTMLTextAreaElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const shareButtonRef = useRef<HTMLButtonElement>(null);
    const historyButtonRef = useRef<HTMLButtonElement>(null);
    const formRef = useRef(form);
    const noteIdRef = useRef<string | null>(noteId ?? null);
    const baseUpdatedAtRef = useRef<string | null>(null);
    const lastSavedKeyRef = useRef<string | null>(null);
    const dirtyRef = useRef(hasFormContent(form));
    const saveStateRef = useRef<SaveState>("draft");
    const savingRef = useRef(false);
    const queuedRef = useRef(false);
    const inFlightRef = useRef<Promise<void> | null>(null);
    const overwriteRef = useRef(false);
    /** Explicit Save intent; cleared only on failure or after a confirmed save. */
    const pendingCloseRef = useRef(false);
    const slashQueryKeyRef = useRef<string | null>(null);
    const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveRef = useRef<(explicit?: boolean) => Promise<void>>(async () => {});
    const contentSelectionRef = useRef({ start: 0, end: 0 });
    const recoveredDraftRef = useRef<RecoveredDraft | null>(null);
    const draftOwnedRef = useRef(false);
    const slashListId = useId();

    const syncContentSelection = useCallback(
      (textarea: HTMLTextAreaElement | null) => {
        if (!textarea) return;
        contentSelectionRef.current = {
          start: textarea.selectionStart ?? textarea.value.length,
          end: textarea.selectionEnd ?? textarea.value.length,
        };
      },
      [],
    );

    /** Toolbar clicks can blur the textarea before the handler reads its range. */
    const getFormatSelection = useCallback(
      (textarea: HTMLTextAreaElement) => {
        const liveStart = textarea.selectionStart ?? 0;
        const liveEnd = textarea.selectionEnd ?? liveStart;
        if (liveStart !== liveEnd) return { start: liveStart, end: liveEnd };

        const remembered = contentSelectionRef.current;
        if (remembered.start === remembered.end) {
          return { start: liveStart, end: liveEnd };
        }
        return {
          start: Math.min(remembered.start, textarea.value.length),
          end: Math.min(remembered.end, textarea.value.length),
        };
      },
      [],
    );

    useEffect(() => {
      recoveredDraftRef.current = recoveredDraft;
    }, [recoveredDraft]);

    useEffect(() => {
      if (ready && !activeNoteId && !recoveredDraft) {
        titleRef.current?.focus({ preventScroll: true });
      }
    }, [activeNoteId, ready, recoveredDraft]);

    const showToast = useCallback((message: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast(message);
      toastTimerRef.current = setTimeout(() => setToast(null), 4200);
    }, []);

    const changeSaveState = useCallback((next: SaveState) => {
      saveStateRef.current = next;
      setSaveState(next);
    }, []);

    const applyForm = useCallback(
      (updater: (current: FormState) => FormState, markDirty = true) => {
        const next = updater(formRef.current);
        formRef.current = next;
        setFormState(next);
        if (markDirty) {
          dirtyRef.current = true;
          if (!savingRef.current) {
            changeSaveState(navigator.onLine ? "draft" : "offline");
          }
        }
      },
      [changeSaveState],
    );

    const loadForm = useCallback(
      (next: FormState) => {
        formRef.current = next;
        setFormState(next);
        contentSelectionRef.current = {
          start: next.content.length,
          end: next.content.length,
        };
        dirtyRef.current = true;
        changeSaveState(navigator.onLine ? "draft" : "offline");
      },
      [changeSaveState],
    );

    const setFormFromSavedNote = useCallback(
      (note: Note, markDirty = false, preserveLocal = false) => {
        noteIdRef.current = note.id;
        setActiveNoteId(note.id);
        baseUpdatedAtRef.current = note.updatedAt;
        setSavedNote(note);

        if (preserveLocal) {
          // A newer local edit landed while the request was in flight. Keep it
          // and let the queued save replay against the fresh updatedAt.
          dirtyRef.current = true;
          changeSaveState("draft");
          return;
        }

        const next = formFromNote(note);
        formRef.current = next;
        setFormState(next);
        contentSelectionRef.current = {
          start: next.content.length,
          end: next.content.length,
        };
        lastSavedKeyRef.current = formKey(next);
        dirtyRef.current = markDirty;
        changeSaveState(markDirty ? "draft" : "saved");
      },
      [changeSaveState],
    );

    const deleteStagedImages = useCallback(
      async (id: string) => {
        const imageIds = Array.from(
          new Set(stagedImageRemovals.map((removal) => removal.id)),
        );
        if (imageIds.length === 0) return;

        let failed = 0;
        for (const imageId of imageIds) {
          try {
            const response = await fetch(`/api/images/${imageId}`, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ noteId: id }),
            });
            if (!response.ok) failed += 1;
          } catch {
            failed += 1;
          }
        }

        if (failed > 0) {
          showToast("Note saved, but some removed images could not be unlinked.");
        }
      },
      [showToast, stagedImageRemovals],
    );

    const save = useCallback(
      async (explicit = false): Promise<void> => {
        if (explicit && variant === "panel" && panelClose) {
          pendingCloseRef.current = true;
        }
        const cancelPanelClose = () => {
          if (explicit) pendingCloseRef.current = false;
        };
        if (savingRef.current) {
          queuedRef.current = true;
          return inFlightRef.current ?? Promise.resolve();
        }

        if (saveStateRef.current === "conflict" && !explicit) return;
        // A restored draft needs the user's review before it touches the server.
        if (recoveredDraftRef.current && !explicit) return;

        if (!dirtyRef.current && !explicit) {
          changeSaveState("saved");
          return;
        }

        const current = formRef.current;
        if (!current.title.trim()) {
          if (explicit) {
            setError("A title is required.");
            requestAnimationFrame(() => errorRef.current?.focus());
          }
          changeSaveState("draft");
          cancelPanelClose();
          return;
        }

        if (!navigator.onLine) {
          changeSaveState("offline");
          cancelPanelClose();
          return;
        }

        const key = formKey(current);
        const id = noteIdRef.current;
        if (id && !explicit && key === lastSavedKeyRef.current) {
          dirtyRef.current = false;
          changeSaveState("saved");
          return;
        }

        savingRef.current = true;
        dirtyRef.current = false;
        changeSaveState("saving");
        setError(null);

        const body: Record<string, unknown> = {
          title: current.title,
          content: current.content,
          tags: mergeFormTags(current),
          notebookId: current.notebookId,
        };
        if (id && baseUpdatedAtRef.current && !overwriteRef.current) {
          body.expectedUpdatedAt = baseUpdatedAtRef.current;
        }
        overwriteRef.current = false;

        let savedOk = false;
        const task = (async () => {
          try {
            const response = await fetch(id ? `/api/notes/${id}` : "/api/notes", {
              method: id ? "PATCH" : "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });

            if (response.status === 409) {
              dirtyRef.current = true;
              changeSaveState("conflict");
              setError(
                "This note changed in another session. Review the saved version or overwrite it.",
              );
              cancelPanelClose();
              return;
            }

            if (!response.ok) {
              throw new Error(await readApiError(response, "Could not save the note."));
            }

            const saved = await readApiJson(
              response,
              noteResponseSchema,
              "Could not save the note.",
            );
            savedOk = true;
            const hasNewerLocalEdit = formKey(formRef.current) !== key;
            setFormFromSavedNote(saved, hasNewerLocalEdit, hasNewerLocalEdit);
            if (!id && saved.id) {
              // The note now exists, so make a reload or shared URL land on the
              // edit route instead of creating another blank note.
              window.history.replaceState(
                null,
                "",
                `/notes/${encodeURIComponent(saved.id)}/edit`,
              );
            }
            lastSavedKeyRef.current = hasNewerLocalEdit
              ? key
              : formKey(formRef.current);
            setAvailableTags((tags) =>
              Array.from(new Set([...tags, ...visibleTags(saved.tags)])).sort(),
            );
            dispatchNoteUpdated(saved);
            await deleteStagedImages(saved.id);
            setStagedImageRemovals([]);
            if (!hasNewerLocalEdit) changeSaveState("saved");
          } catch (err) {
            dirtyRef.current = true;
            changeSaveState("error");
            setError(err instanceof Error ? err.message : "Could not save the note.");
            cancelPanelClose();
          }
        })();

        inFlightRef.current = task;
        try {
          await task;
        } finally {
          savingRef.current = false;
          inFlightRef.current = null;
        }

        const shouldReplay = queuedRef.current && dirtyRef.current;
        queuedRef.current = false;
        if (shouldReplay && saveStateRef.current !== "conflict") {
          await saveRef.current(false);
        }

        if (
          pendingCloseRef.current &&
          savedOk &&
          saveStateRef.current === "saved" &&
          variant === "panel" &&
          panelClose
        ) {
          pendingCloseRef.current = false;
          panelClose();
        }
        // A newer local edit can leave the state "draft" after a successful
        // request. Keep the pending intent so the next confirmed save closes.
      },
      [changeSaveState, deleteStagedImages, panelClose, setFormFromSavedNote, variant],
    );
    saveRef.current = save;

    const autosaveOnBlur = useCallback(() => {
      void saveRef.current(false);
    }, []);

    /** Synchronous copy for unload and close, where async fetches may not finish. */
    const persistCurrentDraft = useCallback(() => {
      if (!ready || !hasFormContent(formRef.current)) return;
      if (!dirtyRef.current && saveStateRef.current === "saved") return;
      writeDraft({
        ...formRef.current,
        editingId: noteIdRef.current,
        kind: resolveNoteKind(formRef.current.propertyTags),
        updatedAt: baseUpdatedAtRef.current,
        stagedImageRemovals,
      });
      draftOwnedRef.current = true;
    }, [ready, stagedImageRemovals]);

    const flush = useCallback(async () => {
      persistCurrentDraft();
      if (savingRef.current && inFlightRef.current) {
        await inFlightRef.current;
      }
      // Loss prevention is not an explicit approval of a recovered draft, so
      // use the same guarded path as the debounce.
      if (dirtyRef.current && saveStateRef.current !== "conflict") {
        await saveRef.current(false);
      }
    }, [persistCurrentDraft]);

    useImperativeHandle(ref, () => ({ flush }), [flush]);

    const handleClose = useCallback(() => {
      if (variant === "panel" && panelClose) {
        // The panel shell owns the pending-save flush and the single close path.
        panelClose();
        return;
      }
      void flush().finally(() => {
        if (onClose) onClose();
        else router.back();
      });
    }, [flush, onClose, panelClose, router, variant]);

    // Load the note or restore a local draft before enabling autosave.
    useEffect(() => {
      let cancelled = false;

      void (async () => {
        try {
          const metaResponse = await fetch("/api/notes?limit=1");
          if (metaResponse.ok) {
            const meta = await readApiJson(
              metaResponse,
              notesPageResponseSchema,
              "Could not load notebooks.",
            );
            if (!cancelled) {
              setNotebooks(meta.notebooks);
              setAvailableTags(meta.tags);
            }
          }
        } catch {
          // The editor still works without the notebook directory.
        }

        const storedDraft = readDraft();
        const draft =
          storedDraft &&
          draftMatchesRoute(storedDraft, noteId, draftNoteId, initialKind)
            ? storedDraft
            : null;
        draftOwnedRef.current = Boolean(draft);
        let saved: Note | null = null;

        if (noteId) {
          try {
            const response = await fetch(`/api/notes/${noteId}`);
            if (response.ok) {
              saved = await readApiJson(
                response,
                noteResponseSchema,
                "Could not load the note.",
              );
            }
          } catch {
            // Leave the editor open with an empty draft and a save error.
          }
        }

        if (cancelled) return;

        if (saved) {
          setFormFromSavedNote(saved);
          if (draft) {
            loadForm(draft);
            baseUpdatedAtRef.current = draft.updatedAt ?? saved.updatedAt;
            setStagedImageRemovals(draft.stagedImageRemovals ?? []);
            setRecoveredDraft(
              draft.updatedAt === saved.updatedAt
                ? { kind: "recovered" }
                : { kind: "changed", note: saved },
            );
          }
        } else if (draft) {
          loadForm(draft);
          noteIdRef.current = draft.editingId;
          setActiveNoteId(draft.editingId);
          baseUpdatedAtRef.current = draft.updatedAt ?? null;
          setStagedImageRemovals(draft.stagedImageRemovals ?? []);
          setRecoveredDraft({ kind: "recovered" });

          if (draft.editingId) {
            try {
              const response = await fetch(`/api/notes/${draft.editingId}`);
              if (cancelled) return;
              if (response.status === 404) {
                noteIdRef.current = null;
                setActiveNoteId(null);
                baseUpdatedAtRef.current = null;
                setRecoveredDraft({ kind: "deleted" });
              } else if (response.ok) {
                const source = await readApiJson(
                  response,
                  noteResponseSchema,
                  "Could not verify the restored note.",
                );
                baseUpdatedAtRef.current = draft.updatedAt ?? source.updatedAt;
                if (draft.updatedAt !== source.updatedAt) {
                  setRecoveredDraft({ kind: "changed", note: source });
                }
              }
            } catch {
              // The draft remains usable even when verification fails.
            }
          }
        } else if (initialKind) {
          applyForm(() => ({
            ...EMPTY_FORM,
            propertyTags: [noteKindTag(initialKind)],
            notebookId: initialNotebookId,
          }));
          dirtyRef.current = false;
          changeSaveState("saved");
        } else {
          noteIdRef.current = null;
          setActiveNoteId(null);
          baseUpdatedAtRef.current = null;
          formRef.current = { ...EMPTY_FORM, notebookId: initialNotebookId };
          setFormState(formRef.current);
          dirtyRef.current = false;
          if (noteId) {
            setError(
              "Could not load this note. Saving will create a new note instead.",
            );
          }
          changeSaveState("saved");
        }

        setReady(true);
      })();

      return () => {
        cancelled = true;
      };
    }, [
      applyForm,
      changeSaveState,
      draftNoteId,
      initialKind,
      initialNotebookId,
      loadForm,
      noteId,
      setFormFromSavedNote,
    ]);

    // Organization changes made in the shared drawer refresh the editor's
    // directory suggestions without losing the current draft.
    useEffect(() => {
      const handleRefresh = (event: Event) => {
        const detail = (event as CustomEvent<OrganizationRefreshDetail>).detail;
        if (detail?.tags) setAvailableTags(detail.tags.map((tag) => tag.name));
        if (detail?.notebooks) setNotebooks(detail.notebooks);
      };

      window.addEventListener(NOTES_REFRESH_EVENT, handleRefresh);
      return () => window.removeEventListener(NOTES_REFRESH_EVENT, handleRefresh);
    }, []);

    // Local draft autosave survives a refresh before the server save lands.
    // Once the server confirms a save, the draft is removed so the next editor
    // session does not offer stale text as a recovery.
    useEffect(() => {
      if (!ready) return;
      const timeout = setTimeout(() => {
        const needsLocalCopy = dirtyRef.current || saveState !== "saved";
        if (hasFormContent(formRef.current) && needsLocalCopy) {
          writeDraft({
            ...formRef.current,
            editingId: noteIdRef.current,
            kind: resolveNoteKind(formRef.current.propertyTags),
            updatedAt: baseUpdatedAtRef.current,
            stagedImageRemovals,
          });
          draftOwnedRef.current = true;
        } else if (draftOwnedRef.current) {
          // Never delete a draft that belongs to a different note or kind.
          clearDraft();
          draftOwnedRef.current = false;
        }
      }, 300);
      return () => clearTimeout(timeout);
    }, [form, ready, saveState, stagedImageRemovals]);

    // Server autosave is debounced and coalesced so typing does not create a
    // revision per keystroke.
    useEffect(() => {
      if (
        !ready ||
        !dirtyRef.current ||
        saveState === "conflict" ||
        recoveredDraft
      ) {
        return;
      }
      const timeout = setTimeout(() => {
        void saveRef.current(false);
      }, 750);
      return () => clearTimeout(timeout);
    }, [form, ready, recoveredDraft, saveState]);

    useEffect(() => {
      function handleOnline() {
        if (dirtyRef.current) void saveRef.current(false);
        else changeSaveState("saved");
      }
      function handleOffline() {
        if (!savingRef.current) changeSaveState("offline");
      }
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
      return () => {
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("offline", handleOffline);
      };
    }, [changeSaveState]);

    // Flush pending edits whenever the editor can lose focus or the route.
    // These are best effort: close, Ctrl+S, and the debounce remain the primary
    // save paths, but they must not leave unsaved text behind on navigation.
    useEffect(() => {
      function flushIfDirty() {
        if (dirtyRef.current) void flush();
      }
      function handleVisibilityChange() {
        if (document.visibilityState === "hidden") flushIfDirty();
      }

      window.addEventListener("blur", flushIfDirty);
      window.addEventListener("pagehide", flushIfDirty);
      window.addEventListener("beforeunload", flushIfDirty);
      window.addEventListener("popstate", flushIfDirty);
      document.addEventListener("visibilitychange", handleVisibilityChange);
      return () => {
        window.removeEventListener("blur", flushIfDirty);
        window.removeEventListener("pagehide", flushIfDirty);
        window.removeEventListener("beforeunload", flushIfDirty);
        window.removeEventListener("popstate", flushIfDirty);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }, [flush]);

    useEffect(() => {
      return () => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      };
    }, []);

    useEffect(() => {
      if (saveState === "error" || saveState === "conflict") {
        requestAnimationFrame(() => errorRef.current?.focus());
      }
    }, [saveState]);

    useEffect(() => {
      function handleKeyDown(event: KeyboardEvent) {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
          event.preventDefault();
          void saveRef.current(true);
        }
      }
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    const nearContentLimit =
      form.content.length >= MAX_NOTE_CONTENT_LENGTH - 250;
    const remainingContentChars = MAX_NOTE_CONTENT_LENGTH - form.content.length;
    const wordCount = countWords(form.content);
    const slashOptions = useMemo(
      () => (slashQuery ? filterSlashCommands(slashQuery.query) : []),
      [slashQuery],
    );
    const editorImageIds = useMemo(
      () => extractImageIds(form.content),
      [form.content],
    );
    const notebookOptions = useMemo(
      () =>
        notebooks.map((notebook) => ({
          value: notebook.id,
          label: notebook.name,
        })),
      [notebooks],
    );
    const pickerTags = useMemo(
      () =>
        Array.from(
          new Set([
            ...availableTags,
            ...form.tags
              .split(",")
              .map((tag) => tag.trim().replace(/^#+/, ""))
              .filter(Boolean),
          ]),
        ).sort(),
      [availableTags, form.tags],
    );

    const updateSlashQuery = useCallback((value: string, caret: number) => {
      const next = findSlashQuery(value, caret);
      const nextKey = next ? `${next.start}:${next.end}:${next.query}` : null;
      if (nextKey === slashQueryKeyRef.current) return;
      slashQueryKeyRef.current = nextKey;
      setSlashQuery(next);
      setSlashIndex(0);
    }, []);

    const applyFormat = useCallback(
      (before: string, after: string, placeholder: string) => {
        const textarea = contentRef.current;
        if (!textarea) return;
        const selection = getFormatSelection(textarea);
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(selection.start, selection.end);
        const result = formatSelection(
          textarea.value,
          selection.start,
          selection.end,
          before,
          after,
          placeholder,
        );
        applyForm(() => ({ ...formRef.current, content: result.content }));
        contentSelectionRef.current = {
          start: result.selectionStart,
          end: result.selectionEnd,
        };
        requestAnimationFrame(() => {
          textarea.focus({ preventScroll: true });
          textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
        });
      },
      [applyForm, getFormatSelection],
    );

    const applyLineFormat = useCallback(
      (prefix: string) => {
        const textarea = contentRef.current;
        if (!textarea) return;
        const selection = getFormatSelection(textarea);
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(selection.start, selection.end);
        const result = formatLines(
          textarea.value,
          selection.start,
          selection.end,
          prefix,
        );
        applyForm(() => ({ ...formRef.current, content: result.content }));
        contentSelectionRef.current = {
          start: result.selectionStart,
          end: result.selectionEnd,
        };
        requestAnimationFrame(() => {
          textarea.focus({ preventScroll: true });
          textarea.setSelectionRange(result.selectionStart, result.selectionEnd);
        });
      },
      [applyForm, getFormatSelection],
    );

    const handleFormatAction = useCallback(
      (action: (typeof FORMAT_ACTIONS)[number]) => {
        if (action.id === "link") {
          const textarea = contentRef.current;
          if (!textarea) return;
          const value = textarea.value;
          const { start, end } = getFormatSelection(textarea);
          setLinkDialog({ label: value.slice(start, end), start, end });
          return;
        }
        if ("prefix" in action) {
          applyLineFormat(action.prefix);
          return;
        }
        applyFormat(action.before, action.after, action.placeholder);
      },
      [applyFormat, applyLineFormat, getFormatSelection],
    );

    const insertIntoContent = useCallback(
      (text: string) => {
        const textarea = contentRef.current;
        const value = formRef.current.content;
        const start = textarea?.selectionStart ?? value.length;
        const end = textarea?.selectionEnd ?? value.length;
        const before = value.slice(0, start);
        const after = value.slice(end);
        const leading = before && !before.endsWith("\n") ? "\n" : "";
        const trailing = after && !after.startsWith("\n") ? "\n\n" : "\n";
        const next = `${before}${leading}${text}${trailing}${after}`;
        const caret = before.length + leading.length + text.length + trailing.length;
        applyForm(() => ({ ...formRef.current, content: next }));
        contentSelectionRef.current = { start: caret, end: caret };
        requestAnimationFrame(() => {
          textarea?.focus();
          textarea?.setSelectionRange(caret, caret);
        });
      },
      [applyForm],
    );

    const applyTemplate = useCallback(
      (templateId: string) => {
        const template = getTemplate(templateId);
        if (!template) return;
        const next = applyTemplateToForm(formRef.current, template);
        applyForm(() => ({ ...formRef.current, ...next }));
        contentSelectionRef.current = {
          start: next.content.length,
          end: next.content.length,
        };
        setEditorMode("write");
        showToast(`${template.label} template inserted.`);
        requestAnimationFrame(() => {
          const textarea = contentRef.current;
          textarea?.focus({ preventScroll: true });
          textarea?.setSelectionRange(next.content.length, next.content.length);
        });
      },
      [applyForm, showToast],
    );

    const applySlashCommand = useCallback(
      (commandId: string) => {
        const command = SLASH_COMMANDS.find((item) => item.id === commandId);
        if (!command || !slashQuery) return;
        const { content, caret } = replaceSlashToken(
          formRef.current.content,
          slashQuery,
          command.snippet,
        );
        applyForm(() => ({ ...formRef.current, content }));
        contentSelectionRef.current = { start: caret, end: caret };
        slashQueryKeyRef.current = null;
        setSlashQuery(null);
        setSlashIndex(0);
        requestAnimationFrame(() => {
          const textarea = contentRef.current;
          textarea?.focus({ preventScroll: true });
          textarea?.setSelectionRange(caret, caret);
        });
      },
      [applyForm, slashQuery],
    );

    const insertLink = useCallback(
      (label: string, url: string) => {
        if (!linkDialog) return;
        const text = label.replace(/]/g, "\\]");
        const markdown = `[${text}](${url})`;
        const current = contentRef.current?.value ?? formRef.current.content;
        const content = `${current.slice(0, linkDialog.start)}${markdown}${current.slice(linkDialog.end)}`;
        const selectionStart = linkDialog.start + 1;
        applyForm(() => ({ ...formRef.current, content }));
        contentSelectionRef.current = {
          start: selectionStart,
          end: selectionStart + text.length,
        };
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
      [applyForm, linkDialog],
    );

    const uploadImageFiles = useCallback(
      async (files: File[]) => {
        const candidates = files.filter((file) => ALLOWED_IMAGE_TYPES.has(file.type));
        if (candidates.length === 0) {
          showToast("Choose a PNG, JPEG, WebP, GIF, or AVIF image.");
          return;
        }

        setUploadingImage(true);
        const markdown: string[] = [];
        try {
          for (const file of candidates) {
            if (file.size > MAX_IMAGE_BYTES) {
              showToast(`${file.name} is larger than 5 MB.`);
              continue;
            }
            const payload = new FormData();
            payload.append("file", file);
            try {
              const response = await fetch("/api/images", {
                method: "POST",
                body: payload,
              });
              const data = (await response.json().catch(() => ({}))) as {
                url?: string;
                error?: string;
              };
              if (!response.ok || !data.url) {
                throw new Error(data.error ?? `Could not upload ${file.name}.`);
              }
              markdown.push(`![image](${data.url})`);
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : `Could not upload ${file.name}.`,
              );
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
        const spans = findImageReferenceSpans(formRef.current.content, id);
        if (spans.length === 0) return;
        setError(null);
        applyForm(() => ({
          ...formRef.current,
          content: removeImageSpans(formRef.current.content, spans),
        }));
        setStagedImageRemovals((current) => [...current, { id, spans }]);
        showToast("Image reference will be removed when you save.");
      },
      [applyForm, showToast],
    );

    const undoImageRemovals = useCallback(() => {
      if (stagedImageRemovals.length === 0) return;
      applyForm(() => {
        let content = formRef.current.content;
        for (const removal of [...stagedImageRemovals].reverse()) {
          content = restoreImageSpans(content, removal.spans);
        }
        return { ...formRef.current, content };
      });
      setStagedImageRemovals([]);
      showToast("Image removals undone.");
    }, [applyForm, showToast, stagedImageRemovals]);

    const changeImageAlt = useCallback(
      (id: string, alt: string) => {
        applyForm(() => ({
          ...formRef.current,
          content: setImageAlt(formRef.current.content, id, alt),
        }));
      },
      [applyForm],
    );

    const handleImageDrop = useCallback(
      (event: DragEvent<HTMLTextAreaElement>) => {
        event.preventDefault();
        setImageDragActive(false);
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) void uploadImageFiles(files);
      },
      [uploadImageFiles],
    );

    const handleImagePaste = useCallback(
      (event: ClipboardEvent<HTMLTextAreaElement>) => {
        const files = Array.from(event.clipboardData.files);
        if (files.length === 0) return;
        event.preventDefault();
        void uploadImageFiles(files);
      },
      [uploadImageFiles],
    );

    const openEditorShare = useCallback(async () => {
      if (!savedNote) return;
      setShareActive(false);
      setShareExpiresAt(null);
      setShareOpen(true);
      try {
        const response = await fetch(`/api/notes/${savedNote.id}/share`);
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
    }, [savedNote]);

    const togglePin = useCallback(async () => {
      if (!savedNote) return;
      try {
        const response = await fetch(`/api/notes/${savedNote.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pinned: !savedNote.pinned,
            expectedUpdatedAt: savedNote.updatedAt,
          }),
        });
        if (!response.ok) throw new Error("Could not update the note.");
        const updated = await readApiJson(
          response,
          noteResponseSchema,
          "Could not update the note.",
        );
        setSavedNote(updated);
        baseUpdatedAtRef.current = updated.updatedAt;
        dispatchNoteUpdated(updated);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update the note.");
      }
    }, [savedNote]);

    const duplicateNote = useCallback(async () => {
      const current = formRef.current;
      if (!current.title.trim()) return;
      try {
        const response = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: `${current.title} (copy)`,
            content: current.content,
            tags: mergeFormTags(current),
            notebookId: current.notebookId,
          }),
        });
        if (!response.ok) throw new Error("Could not duplicate the note.");
        const created = await readApiJson(
          response,
          noteResponseSchema,
          "Could not duplicate the note.",
        );
        dispatchNoteUpdated(created);
        showToast("Note duplicated.");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not duplicate the note.");
      }
    }, [showToast]);

    const reloadSavedNote = useCallback(async () => {
      if (!noteIdRef.current) {
        setRecoveredDraft(null);
        return;
      }
      try {
        const response = await fetch(`/api/notes/${noteIdRef.current}`);
        if (!response.ok) return;
        const note = await readApiJson(
          response,
          noteResponseSchema,
          "Could not reload the note.",
        );
        setFormFromSavedNote(note);
        setRecoveredDraft(null);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not reload the note.");
      }
    }, [setFormFromSavedNote]);

    const overwriteSavedNote = useCallback(() => {
      overwriteRef.current = true;
      setError(null);
      changeSaveState("draft");
      dirtyRef.current = true;
      void saveRef.current(true);
    }, [changeSaveState]);

    const applyRecoveredNote = useCallback(
      (note: Note) => {
        clearDraft();
        draftOwnedRef.current = false;
        setFormFromSavedNote(note, true);
        setRecoveredDraft(null);
        showToast("Loaded the saved note.");
      },
      [setFormFromSavedNote, showToast],
    );

    const restoreEditorFromHistory = useCallback(
      (note: Note) => {
        clearDraft();
        draftOwnedRef.current = false;
        setFormFromSavedNote(note, true);
        setHistoryOpen(false);
        showToast("Restored a previous version.");
      },
      [setFormFromSavedNote, showToast],
    );

    const loadRevisionIntoDraft = useCallback(
      (revision: NoteRevision) => {
        loadForm({
          title: revision.title,
          content: revision.content,
          tags: visibleTags(revision.tags).join(", "),
          propertyTags: writePropertyTags(
            revision.tags.filter(isReservedPropertyTag),
            {},
          ),
          notebookId: formRef.current.notebookId,
        });
        draftOwnedRef.current = true;
        setRecoveredDraft(null);
        setHistoryOpen(false);
        showToast("Loaded the version into your draft. Review before saving.");
      },
      [loadForm, showToast],
    );

    function handleContentKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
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
          handleFormatAction({
            id: "link",
            label: "Link",
            text: "Link",
            textClass: "",
            before: "[",
            after: "](https://)",
            placeholder: "label",
          });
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
        setSlashIndex((current) => (current + 1) % slashOptions.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashIndex(
          (current) => (current - 1 + slashOptions.length) % slashOptions.length,
        );
      } else if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        applySlashCommand(slashOptions[slashIndex].id);
      }
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      void save(true);
    }

    const errorBanner = error && (
      <div
        ref={errorRef}
        role="alert"
        tabIndex={-1}
        className="border-t border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive focus:outline-none sm:px-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1">{error}</span>
          {saveState === "conflict" && noteIdRef.current && (
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => void reloadSavedNote()}>
                Reload saved note
              </Button>
              <Button type="button" size="sm" variant="destructive" onClick={overwriteSavedNote}>
                Overwrite
              </Button>
            </>
          )}
        </div>
      </div>
    );

    return (
      <section
        data-note-editor=""
        data-note-editor-panel={variant === "panel" ? "" : undefined}
        data-note-editor-page={variant === "page" ? "" : undefined}
        data-state="open"
        className="flex h-full min-h-0 flex-col font-sans"
      >
        <div className="relative z-10 shrink-0 border-b bg-background/95 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-sm font-semibold">
                {activeNoteId ? "Edit note" : "New note"}
              </h2>
              {ready && saveState !== "saved" && (
                <Badge variant="secondary" className="rounded-full text-[10px]">
                  Draft
                </Badge>
              )}
              <span
                aria-live="polite"
                className="truncate text-[11px] text-muted-foreground"
              >
                {ready ? SAVE_STATUS_LABELS[saveState] : "Loading..."}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              {savedNote && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={savedNote.pinned ? "Unpin note" : "Pin note"}
                    aria-pressed={savedNote.pinned}
                    title={savedNote.pinned ? "Unpin note" : "Pin note"}
                    onClick={() => void togglePin()}
                    className="size-11 md:size-7"
                  >
                    <PinIcon
                      className={cn(
                        "size-3.5",
                        savedNote.pinned && "text-surface-accent",
                      )}
                      aria-hidden
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Duplicate note"
                    title="Duplicate note"
                    onClick={() => void duplicateNote()}
                    className="size-11 md:size-7"
                  >
                    <CopyIcon className="size-3.5" aria-hidden />
                  </Button>
                  <Button
                    ref={shareButtonRef}
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Share note"
                    title="Share note"
                    onClick={() => void openEditorShare()}
                    className="size-11 md:size-7"
                  >
                    <Share2Icon className="size-3.5" aria-hidden />
                  </Button>
                  <Button
                    ref={historyButtonRef}
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Version history for ${savedNote.title || "Untitled note"}`}
                    title="Version history"
                    onClick={() => setHistoryOpen(true)}
                    className="size-11 md:size-7"
                  >
                    <HistoryIcon className="size-3.5" aria-hidden />
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close editor"
                onClick={handleClose}
                className="size-11 md:size-7"
              >
                <XIcon className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
          {errorBanner}
          {recoveredDraft && (
            <div
              data-recovered-draft=""
              role={recoveredDraft.kind === "recovered" ? "status" : "alert"}
              className="flex flex-wrap items-center gap-2 border-t bg-muted/50 px-3 py-2 text-xs sm:px-4"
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

        <form
          onSubmit={handleSubmit}
          aria-busy={!ready || saveState === "saving"}
          className="flex min-h-0 flex-1 flex-col"
        >
          <fieldset disabled={!ready} className="contents">
            <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_auto] gap-3 overflow-y-auto overscroll-contain p-3 sm:gap-4 sm:p-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
              <ScrollSlider
                asChild
                data-note-editor-metadata=""
                className="space-y-2.5 overflow-visible sm:space-y-3 md:min-h-0 md:overflow-y-auto md:pr-4"
              >
                <div>
              <div className="space-y-1">
                <Label htmlFor={FIELD_IDS.title}>Title</Label>
                <Input
                  ref={titleRef}
                  id={FIELD_IDS.title}
                  value={form.title}
                  onChange={(event) =>
                    applyForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  onBlur={autosaveOnBlur}
                  placeholder="Untitled note"
                />
              </div>

              <TagPicker
                id={FIELD_IDS.tags}
                label="Tags"
                value={form.tags}
                onChange={(next) =>
                  applyForm((current) => ({ ...current, tags: next }))
                }
                availableTags={pickerTags}
                multiple
                description="Comma separated, up to 10 tags. Properties are managed below."
              />

              <div className="-mt-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Manage tags"
                  onClick={() => openOrganization("tags")}
                  className="min-h-11 gap-1.5 px-2 text-xs text-muted-foreground md:min-h-0"
                >
                  <TagsIcon aria-hidden />
                  Manage tags
                </Button>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={FIELD_IDS.notebook}>Notebook</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Manage notebooks"
                    onClick={() => openOrganization("notebooks")}
                    className="min-h-11 gap-1.5 px-2 text-xs text-muted-foreground md:min-h-0"
                  >
                    <BookOpenIcon aria-hidden />
                    Manage notebooks
                  </Button>
                </div>
                <Combobox
                  id={FIELD_IDS.notebook}
                  label="Notebook"
                  options={notebookOptions}
                  value={form.notebookId ?? ""}
                  placeholder="Unorganized"
                  onValueChange={(value) =>
                    applyForm((current) => ({
                      ...current,
                      notebookId: value || null,
                    }))
                  }
                />
              </div>

              <NotePropertiesPanel
                key={activeNoteId ?? "new"}
                tags={form.propertyTags}
                disabled={saveState === "saving"}
                onChange={(patch) => {
                  if (!patch.tags) return;
                  applyForm((current) => ({
                    ...current,
                    propertyTags: writePropertyTags(patch.tags ?? [], {}),
                  }));
                }}
              />

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="submit" className="flex-1">
                  {activeNoteId ? "Save changes" : "Add note"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    clearDraft();
                    draftOwnedRef.current = false;
                    formRef.current = { ...EMPTY_FORM, notebookId: initialNotebookId };
                    setFormState(formRef.current);
                    noteIdRef.current = null;
                    setActiveNoteId(null);
                    setSavedNote(null);
                    baseUpdatedAtRef.current = null;
                    lastSavedKeyRef.current = null;
                    dirtyRef.current = false;
                    setStagedImageRemovals([]);
                    setError(null);
                    setRecoveredDraft(null);
                    changeSaveState("saved");
                  }}
                >
                  Discard draft
                </Button>
              </div>
                </div>
              </ScrollSlider>

              <ScrollSlider
                asChild
                data-note-editor-content-pane=""
                className="space-y-2.5 overflow-visible sm:space-y-2 md:min-h-0 md:overflow-y-auto md:pr-1"
              >
                <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {editorMode === "preview" ? (
                  <p className="text-sm font-medium">Content</p>
                ) : (
                  <Label htmlFor={FIELD_IDS.content}>Content</Label>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Combobox
                    id={FIELD_IDS.template}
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
                          onPointerDown={(event) => event.preventDefault()}
                          onClick={() => handleFormatAction(action)}
                          className={cn(
                            "h-8 px-2 text-[11px] md:h-6",
                            action.textClass,
                          )}
                        >
                          {action.text}
                        </Button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
                      {nearContentLimit && (
                        <p
                          id={FIELD_IDS.contentLimit}
                          role="status"
                          className="order-first w-full font-medium text-amber-600 dark:text-amber-400 sm:order-none sm:w-auto"
                        >
                          Approaching the content limit.{" "}
                          <span aria-hidden>
                            {Math.max(0, remainingContentChars).toLocaleString()}{" "}
                            characters left.
                          </span>
                        </p>
                      )}
                      <p
                        id={FIELD_IDS.contentHelp}
                        data-note-length
                        className="ml-auto text-[11px] tabular-nums text-muted-foreground"
                      >
                        {wordCount} word{wordCount === 1 ? "" : "s"} ·{" "}
                        {form.content.length.toLocaleString()}/
                        {MAX_NOTE_CONTENT_LENGTH.toLocaleString()}
                      </p>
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
                      id={FIELD_IDS.content}
                      value={form.content}
                      maxLength={MAX_NOTE_CONTENT_LENGTH}
                      aria-describedby={
                        nearContentLimit
                          ? `${FIELD_IDS.contentHelp} ${FIELD_IDS.contentLimit}`
                          : FIELD_IDS.contentHelp
                      }
                      aria-controls={slashQuery ? slashListId : undefined}
                      aria-activedescendant={
                        slashQuery && slashOptions.length > 0
                          ? `${slashListId}-${slashIndex}`
                          : undefined
                      }
                      onChange={(event) => {
                        syncContentSelection(event.currentTarget);
                        applyForm((current) => ({
                          ...current,
                          content: event.target.value,
                        }));
                        updateSlashQuery(
                          event.target.value,
                          event.target.selectionStart ?? event.target.value.length,
                        );
                      }}
                      onSelect={(event) => {
                        syncContentSelection(event.currentTarget);
                        updateSlashQuery(
                          event.currentTarget.value,
                          event.currentTarget.selectionStart ??
                            event.currentTarget.value.length,
                        );
                      }}
                      onClick={(event) => {
                        syncContentSelection(event.currentTarget);
                        updateSlashQuery(
                          event.currentTarget.value,
                          event.currentTarget.selectionStart ??
                            event.currentTarget.value.length,
                        );
                      }}
                      onKeyUp={(event) => {
                        if (!event.metaKey && !event.ctrlKey) {
                          syncContentSelection(event.currentTarget);
                        }
                      }}
                      onBlur={autosaveOnBlur}
                      onKeyDown={handleContentKeyDown}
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
                        "min-h-40 w-full resize-none rounded-none border-0 bg-transparent px-0 font-sans shadow-none focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent sm:min-h-44",
                        editorMode === "split" && "lg:min-h-52",
                        imageDragActive && "bg-surface-accent/5",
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
                        <span className="lg:hidden">Write + preview below</span>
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

              {(editorImageIds.length > 0 || stagedImageRemovals.length > 0) && (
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
                          onChange={(event) => changeImageAlt(id, event.target.value)}
                          placeholder="Alt text"
                          className="h-8 w-16 px-1.5 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
                </div>
              </ScrollSlider>
            </div>

            <p className="shrink-0 border-t px-3 py-2 text-[11px] text-muted-foreground sm:px-4">
              <kbd className="font-sans">Ctrl/Cmd + S</kbd> to save · changes
              save automatically
            </p>
          </fieldset>
        </form>

        <LinkDialog
          open={Boolean(linkDialog)}
          initialLabel={linkDialog?.label ?? ""}
          onInsert={insertLink}
          onClose={() => setLinkDialog(null)}
        />
        {savedNote && (
          <>
            <NoteHistory
              noteId={savedNote.id}
              noteTitle={savedNote.title}
              currentNote={savedNote}
              open={historyOpen}
              onOpenChange={setHistoryOpen}
              trigger={false}
              returnFocusRef={historyButtonRef}
              onRestored={restoreEditorFromHistory}
              onRestoreDraft={loadRevisionIntoDraft}
            />
            <ShareNote
              key={`editor-share-${savedNote.id}`}
              noteId={savedNote.id}
              noteTitle={savedNote.title}
              initialActive={shareActive}
              initialExpiresAt={shareExpiresAt}
              open={shareOpen}
              onOpenChange={setShareOpen}
              trigger={false}
              returnFocusRef={shareButtonRef}
              anchorRef={shareButtonRef}
            />
          </>
        )}

        {toast && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-[calc(1rem+var(--safe-bottom))] left-1/2 z-[110] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-xs text-background shadow-lg"
          >
            {toast}
          </div>
        )}
      </section>
    );
  },
);
