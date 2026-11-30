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
import { SearchIcon } from "lucide-react";

import { useOrganizationUI } from "@/components/organization/organization-provider";
import { Input } from "@/components/ui/input";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import {
  NOTE_KINDS,
  NOTE_KIND_LABELS,
  taskPropertySummary,
  visibleTags,
  type NoteKind,
} from "@/lib/note-properties";
import { NOTE_TEMPLATES } from "@/lib/templates";
import {
  UNORGANIZED_NOTEBOOK,
  type Note,
  type Notebook,
  type NotesPageResponse,
} from "@/lib/notes-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import {
  VIEW_KINDS,
  VIEW_KIND_LABELS,
  type ViewKind,
} from "@/lib/view-store";

type CommandPaletteProps = {
  open: boolean;
  tags: string[];
  notebooks: Notebook[];
  notes: Note[];
  pinnedOnly: boolean;
  activeNotebook: string;
  canSave: boolean;
  currentView: ViewKind;
  onClose: () => void;
  onNewNote: (kind?: NoteKind) => void;
  onSaveNote: () => void;
  onApplyTemplate: (templateId: string) => void;
  onTogglePinnedFilter: () => void;
  onSelectView: (kind: ViewKind) => void;
  onSaveView: () => void;
  onClearFilters: () => void;
  onFilterTag: (tag: string) => void;
  onFilterNotebook: (notebookId: string) => void;
  onOpenNote: (note: Note) => void;
  onNavigate: (href: string) => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

type PaletteItem = {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
};

export function CommandPalette({
  open,
  tags,
  notebooks,
  notes,
  pinnedOnly,
  activeNotebook,
  canSave,
  currentView,
  onClose,
  onNewNote,
  onSaveNote,
  onApplyTemplate,
  onTogglePinnedFilter,
  onSelectView,
  onSaveView,
  onClearFilters,
  onFilterTag,
  onFilterNotebook,
  onOpenNote,
  onNavigate,
  returnFocusRef: externalReturnFocusRef,
}: CommandPaletteProps) {
  const { open: openOrganization } = useOrganizationUI();
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const capturedFocusRef = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Note[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const viewport = useVisualViewport();

  useBodyScrollLock(open);

  const close = useCallback(() => {
    const external = externalReturnFocusRef?.current;
    const target =
      external?.isConnected === false
        ? capturedFocusRef.current
        : (external ?? capturedFocusRef.current);
    if (target?.isConnected) {
      target.focus({ preventScroll: true });
    }
    onClose();
  }, [externalReturnFocusRef, onClose]);

  useFocusTrap({ ref: panelRef, active: open, onEscape: close });

  useEffect(() => {
    if (!open) return;

    capturedFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    queueMicrotask(() => {
      setQuery("");
      setResults([]);
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !panelRef.current?.contains(target)) close();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [close, open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || !trimmed) return;

    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) setSearching(true);
    });

    const timeout = setTimeout(() => {
      void (async () => {
        try {
          const params = new URLSearchParams({ q: trimmed.slice(0, 100), limit: "20" });
          const response = await fetch(`/api/notes?${params.toString()}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("Search failed");
          const data = (await response.json()) as NotesPageResponse;
          if (!controller.signal.aborted) setResults(data.notes);
        } catch {
          if (!controller.signal.aborted) setResults([]);
        } finally {
          if (!controller.signal.aborted) setSearching(false);
        }
      })();
    }, 150);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [open, query]);

  const commands = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: "new-note",
        group: "Actions",
        label: "New note",
        hint: "Open a blank draft",
        run: onNewNote,
      },
      ...NOTE_KINDS.filter((kind) => kind !== "note").map((kind) => ({
        id: `new-${kind}`,
        group: "Actions",
        label: `New ${NOTE_KIND_LABELS[kind].toLowerCase()}`,
        hint: `Open a blank ${NOTE_KIND_LABELS[kind].toLowerCase()} draft`,
        run: () => onNewNote(kind),
      })),
      {
        id: "manage-tags",
        group: "Actions",
        label: "Manage tags",
        hint: "Create, rename, or merge tags",
        run: () => openOrganization("tags"),
      },
      {
        id: "manage-notebooks",
        group: "Actions",
        label: "Manage notebooks",
        hint: "Create, rename, or delete notebooks",
        run: () => openOrganization("notebooks"),
      },
      {
        id: toggleKey,
        group: "Filters",
        label: pinnedOnly ? "Show all notes" : "Show pinned notes",
        hint: "Toggle the pinned filter",
        run: onTogglePinnedFilter,
      },
      {
        id: "clear-filters",
        group: "Filters",
        label: "Clear filters",
        hint: "Reset search, tags, notebooks, and pinned",
        run: onClearFilters,
      },
      ...VIEW_KINDS.map((kind) => ({
        id: `view-${kind}`,
        group: "Views",
        label: `${VIEW_KIND_LABELS[kind]} view`,
        hint:
          currentView === kind
            ? "Current view"
            : `Switch to ${VIEW_KIND_LABELS[kind].toLocaleLowerCase()}`,
        run: () => onSelectView(kind),
      })),
      {
        id: "save-view",
        group: "Views",
        label: "Save current view",
        hint: "Store filters and layout in this browser",
        run: onSaveView,
      },
      {
        id: "open-trash",
        group: "Navigate",
        label: "Open trash",
        hint: "Recently deleted notes",
        run: () => onNavigate("/notes/trash"),
      },
      {
        id: "open-settings",
        group: "Navigate",
        label: "Open settings",
        hint: "Profile, appearance, and data",
        run: () => onNavigate("/settings"),
      },
    ];

    if (canSave) {
      items.unshift({
        id: "save-note",
        group: "Actions",
        label: "Save current note",
        hint: "Same as Ctrl/Cmd + S",
        run: onSaveNote,
      });
    }

    for (const template of NOTE_TEMPLATES) {
      items.push({
        id: `template-${template.id}`,
        group: "Templates",
        label: `Insert ${template.label}`,
        hint: template.description,
        run: () => onApplyTemplate(template.id),
      });
    }

    for (const tag of tags) {
      items.push({
        id: `tag-${tag}`,
        group: "Tags",
        label: `Filter by #${tag}`,
        hint: "Apply this tag filter",
        run: () => onFilterTag(tag),
      });
    }

    items.push({
      id: `notebook-${UNORGANIZED_NOTEBOOK}`,
      group: "Notebooks",
      label: "Filter by Unorganized",
      hint: activeNotebook === UNORGANIZED_NOTEBOOK ? "Active filter" : "Notes with no notebook",
      run: () => onFilterNotebook(UNORGANIZED_NOTEBOOK),
    });

    for (const notebook of notebooks) {
      items.push({
        id: `notebook-${notebook.id}`,
        group: "Notebooks",
        label: `Filter by ${notebook.name}`,
        hint:
          activeNotebook === notebook.id
            ? "Active filter"
            : `${notebook.noteCount} note${notebook.noteCount === 1 ? "" : "s"}`,
        run: () => onFilterNotebook(notebook.id),
      });
    }

    return items;
  }, [
    activeNotebook,
    canSave,
    currentView,
    notebooks,
    openOrganization,
    onApplyTemplate,
    onClearFilters,
    onFilterNotebook,
    onFilterTag,
    onNavigate,
    onNewNote,
    onSaveNote,
    onSaveView,
    onSelectView,
    onTogglePinnedFilter,
    pinnedOnly,
    tags,
  ]);

  const noteItems = useMemo<PaletteItem[]>(() => {
    const source = query.trim() ? results : notes.slice(0, 5);

    return source.map((note) => {
      const tags = visibleTags(note.tags)
        .map((tag) => `#${tag}`)
        .join(" ");
      const summary = taskPropertySummary(note.tags);

      return {
        id: `note-${note.id}`,
        group: query.trim() ? "Notes" : "Recent notes",
        label: note.title,
        hint: [tags, summary].filter(Boolean).join(" · ") || "Open in editor",
        run: () => onOpenNote(note),
      };
    });
  }, [notes, query, results, onOpenNote]);

  const items = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const filteredCommands = normalized
      ? commands.filter((item) =>
          `${item.label} ${item.hint} ${item.group}`
            .toLocaleLowerCase()
            .includes(normalized),
        )
      : commands;

    return [...filteredCommands, ...noteItems];
  }, [commands, noteItems, query]);

  const currentIndex =
    items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);

  const runItem = useCallback(
    (item: PaletteItem | undefined) => {
      if (!item) return;
      onClose();
      item.run();
    },
    [onClose],
  );

  useEffect(() => {
    if (!open || items.length === 0) return;
    document
      .getElementById(`${listId}-${currentIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [currentIndex, items.length, listId, open]);

  if (!open || typeof document === "undefined") return null;

  const topInViewport = Math.max(12, Math.round(viewport.height * 0.12));
  const panelStyle: CSSProperties = {
    top: viewport.offsetTop + topInViewport,
    left: viewport.offsetLeft + viewport.width / 2,
    width: Math.max(0, Math.min(640, viewport.width - 24)),
    maxHeight: Math.max(0, viewport.height - topInViewport - 24),
  };
  const listMaxHeight = Math.max(180, viewport.height - topInViewport - 120);

  return createPortal(
    <ScrollSlider
      as="div"
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-command-palette=""
      tabIndex={-1}
      className="note-preview-enter fixed z-[90] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
      style={panelStyle}
    >
      <div className="border-b px-4 py-3">
        <h2 id={headingId} className="font-sans text-sm font-semibold">
          Command palette
        </h2>
        <div className="relative mt-2">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            role="combobox"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={items.length > 0}
            aria-activedescendant={
              items.length > 0 ? `${listId}-${currentIndex}` : undefined
            }
            aria-label="Search commands and notes"
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              setActiveIndex(0);
              if (!value.trim()) {
                setResults([]);
                setSearching(false);
              }
            }}
            onKeyDown={(event) => {
              if (items.length === 0) return;

              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((current) => (current + 1) % items.length);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex(
                  (current) => (current - 1 + items.length) % items.length,
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                runItem(items[currentIndex]);
              }
            }}
            placeholder="Search commands, tags, and notes..."
            className="pl-9"
          />
        </div>
      </div>

      <ScrollSlider
        as="div"
        id={listId}
        role="listbox"
        aria-label="Commands and notes"
        className="overflow-y-auto overscroll-contain p-2"
        style={{ maxHeight: listMaxHeight }}
      >
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {searching ? "Searching notes..." : "No matching commands."}
          </p>
        ) : (
          items.map((item, index) => {
            const showGroup = index === 0 || items[index - 1].group !== item.group;

            return (
              <div key={item.id}>
                {showGroup && (
                  <p
                    aria-hidden
                    className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    {item.group}
                  </p>
                )}
                <button
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={index === currentIndex}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => runItem(item)}
                  className={`flex w-full flex-col items-start gap-0.5 rounded-lg px-3 py-2 text-left text-sm transition-colors sm:flex-row sm:items-center sm:gap-3 ${
                    index === currentIndex
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-muted/60"
                  }`}
                >
                  <span className="min-w-0 w-full truncate font-medium sm:w-auto sm:flex-1">
                    {item.label}
                  </span>
                  <span
                    className={`min-w-0 max-w-full truncate text-xs sm:max-w-[45%] ${
                      index === currentIndex
                        ? "text-accent-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    {item.hint}
                  </span>
                </button>
              </div>
            );
          })
        )}
      </ScrollSlider>
    </ScrollSlider>,
    document.body,
  );
}

const toggleKey = "toggle-pinned-filter";
