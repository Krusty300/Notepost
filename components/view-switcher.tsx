"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import {
  BellIcon,
  BookmarkPlusIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  Columns3Icon,
  ListIcon,
  ListTodoIcon,
  PencilIcon,
  TableIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import { cn } from "@/lib/utils";
import { PRIORITIES, TASK_STATUSES } from "@/lib/note-properties";
import {
  VIEW_GROUPINGS,
  VIEW_GROUP_LABELS,
  VIEW_KIND_LABELS,
  VIEW_KINDS,
  VIEW_SORTS,
  VIEW_SORT_LABELS,
  VIEW_SWITCHER_SAVE_EVENT,
  normalizeSavedViewName,
  readViewEventFilters,
  useWorkspaceView,
  type ViewFilters,
  type ViewGrouping,
  type ViewKind,
  type ViewSort,
} from "@/lib/view-store";

type ViewSwitcherProps = {
  userId: string;
  className?: string;
};

type Position = {
  top: number;
  left: number;
  width: number;
};

const VIEW_ICONS: Record<ViewKind, LucideIcon> = {
  list: ListIcon,
  board: Columns3Icon,
  calendar: CalendarDaysIcon,
  table: TableIcon,
  tasks: ListTodoIcon,
  reminders: BellIcon,
};

const STATUS_LABELS: Record<(typeof TASK_STATUSES)[number], string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  canceled: "Canceled",
};

const PRIORITY_LABELS: Record<(typeof PRIORITIES)[number], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const OVERLAY_SELECTOR = [
  "[data-note-preview]",
  "[data-note-card-actions]",
  "[data-shortcuts-dialog]",
  "[data-command-palette]",
  "[data-tag-manager]",
  "[data-note-history-dialog]",
  "[data-note-editor][data-state='open']",
  "[data-view-switcher-panel]",
].join(", ");

const CHORD_TARGETS: Record<string, ViewKind> = {
  l: "list",
  b: "board",
  c: "calendar",
  t: "table",
  k: "tasks",
  r: "reminders",
};

function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function ViewSwitcher({ userId, className }: ViewSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    state,
    savedViews,
    setViewState,
    setKind,
    applySavedView,
    saveView,
    renameView,
    deleteView,
  } = useWorkspaceView(userId);

  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<Position | null>(null);
  const [saveFormOpen, setSaveFormOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const saveInputRef = useRef<HTMLInputElement>(null);
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chordPendingRef = useRef(false);
  const focusOnOpenRef = useRef<"radio" | "save">("radio");

  const headingId = useId();
  const panelId = useId();
  const groupSelectId = useId();
  const sortSelectId = useId();
  const queryInputId = useId();
  const rangeFromId = useId();
  const rangeToId = useId();
  const saveInputId = useId();
  const viewport = useVisualViewport();

  const updateFilters = useCallback(
    (updater: (filters: ViewFilters) => ViewFilters) => {
      setViewState((current) => ({
        ...current,
        filters: updater(current.filters),
      }));
    },
    [setViewState],
  );

  const toggleFilterValue = useCallback(
    <T extends string>(key: "statuses" | "priorities", value: T) => {
      updateFilters((filters) => {
        const values = filters[key] as T[];
        const next = values.includes(value)
          ? values.filter((item) => item !== value)
          : [...values, value];
        return { ...filters, [key]: next } as ViewFilters;
      });
    },
    [updateFilters],
  );

  const updateRange = useCallback(
    (from: string, to: string) => {
      updateFilters((filters) => ({ ...filters, range: { from, to } }));
    },
    [updateFilters],
  );

  const activeSavedView = savedViews.find(
    (view) => view.id === state.savedViewId,
  );
  const currentLabel = activeSavedView?.name ?? VIEW_KIND_LABELS[state.kind];
  const CurrentIcon = VIEW_ICONS[state.kind];

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setSaveFormOpen(false);
    setSaveError(null);
    setRenameId(null);
    setRenameError(null);
    if (returnFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true });
      });
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setOpen(false);
      setSaveFormOpen(false);
      setRenameId(null);
    });
  }, [pathname]);

  useEffect(
    () => () => {
      if (chordTimerRef.current) clearTimeout(chordTimerRef.current);
    },
    [],
  );

  const openSaveForm = useCallback(() => {
    setRenameId(null);
    setRenameError(null);
    setSaveError(null);
    focusOnOpenRef.current = "save";
    setSaveFormOpen(true);
    setOpen(true);
    requestAnimationFrame(() => {
      saveInputRef.current?.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    function handleSaveRequest(event: Event) {
      const filters = readViewEventFilters(event);
      if (filters) {
        setViewState((current) => ({ ...current, filters }));
      }
      openSaveForm();
    }

    window.addEventListener(VIEW_SWITCHER_SAVE_EVENT, handleSaveRequest);
    return () =>
      window.removeEventListener(VIEW_SWITCHER_SAVE_EVENT, handleSaveRequest);
  }, [openSaveForm, setViewState]);

  const selectView = useCallback(
    (kind: ViewKind) => {
      setKind(kind);
      close(false);
      if (pathname !== "/notes") router.push("/notes");
    },
    [close, pathname, router, setKind],
  );

  const selectSavedView = useCallback(
    (id: string) => {
      if (!applySavedView(id)) return;
      close(false);
      if (pathname !== "/notes") router.push("/notes");
    },
    [applySavedView, close, pathname, router],
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close(true);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [close, open]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !panelRef.current) return;

    const updatePosition = () => {
      const anchorRect = triggerRef.current?.getBoundingClientRect();
      const panelRect = panelRef.current?.getBoundingClientRect();
      if (!anchorRect || !panelRect) return;

      const viewportWidth =
        viewport.width || window.innerWidth || document.documentElement.clientWidth;
      const viewportHeight =
        viewport.height ||
        window.innerHeight ||
        document.documentElement.clientHeight;
      const margin = 12;
      const width = Math.min(
        336,
        Math.max(160, viewportWidth - margin * 2),
      );
      const maxHeight = Math.max(0, viewportHeight - margin * 2);
      const panelHeight = Math.min(panelRect.height || 320, maxHeight);

      let left = anchorRect.right - width;
      left = Math.min(
        Math.max(left, margin),
        Math.max(margin, viewportWidth - width - margin),
      );

      let top = anchorRect.bottom + 8;
      if (top + panelHeight > viewportHeight - margin) {
        top = anchorRect.top - panelHeight - 8;
      }
      top = Math.min(
        Math.max(top, margin),
        Math.max(margin, viewportHeight - panelHeight - margin),
      );

      setPosition((current) => {
        const next = {
          top: viewport.offsetTop + top,
          left: viewport.offsetLeft + left,
          width,
        };
        if (
          current &&
          current.top === next.top &&
          current.left === next.left &&
          current.width === next.width
        ) {
          return current;
        }
        return next;
      });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, viewport.height, viewport.offsetLeft, viewport.offsetTop, viewport.width]);

  useEffect(() => {
    if (!open || !panelRef.current) return;

    const frame = requestAnimationFrame(() => {
      if (focusOnOpenRef.current === "save") {
        saveInputRef.current?.focus({ preventScroll: true });
      } else {
        panelRef.current
          ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
          ?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat ||
        isTypingTarget(event.target) ||
        document.querySelector(OVERLAY_SELECTOR)
      ) {
        return;
      }

      const key = event.key.toLocaleLowerCase();

      if (chordPendingRef.current) {
        chordPendingRef.current = false;
        if (chordTimerRef.current) {
          clearTimeout(chordTimerRef.current);
          chordTimerRef.current = null;
        }

        const kind = CHORD_TARGETS[key];
        if (kind) {
          event.preventDefault();
          selectView(kind);
        } else if (key === "s") {
          event.preventDefault();
          openSaveForm();
        }
        return;
      }

      if (key === "v") {
        event.preventDefault();
        chordPendingRef.current = true;
        chordTimerRef.current = setTimeout(() => {
          chordTimerRef.current = null;
          chordPendingRef.current = false;
        }, 1200);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openSaveForm, selectView]);

  function handleSaveView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeSavedViewName(saveName);
    if (!normalized) {
      setSaveError("Enter a name for this view.");
      saveInputRef.current?.focus({ preventScroll: true });
      return;
    }

    const created = saveView(normalized, state.filters);
    if (!created) {
      setSaveError("You can save up to 50 views. Try a shorter name.");
      return;
    }

    setSaveFormOpen(false);
    setSaveName("");
    setSaveError(null);
  }

  function handleRenameView(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (!renameView(id, renameName)) {
      setRenameError("Enter a name for this view.");
      return;
    }
    setRenameId(null);
    setRenameName("");
    setRenameError(null);
  }

  const panelMaxHeight = Math.max(0, viewport.height - 24);
  const panelStyle: CSSProperties = {
    top: position?.top ?? 0,
    left: position?.left ?? 0,
    width: position?.width ?? Math.max(160, viewport.width - 24),
    maxHeight: panelMaxHeight,
    opacity: position ? 1 : 0,
    pointerEvents: position ? "auto" : "none",
  };

  const selectClass =
    "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant="outline"
        size="sm"
        data-view-switcher=""
        aria-label={`Change view: ${currentLabel}`}
        aria-keyshortcuts="V"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          focusOnOpenRef.current = "radio";
          setOpen((current) => !current);
        }}
        className={cn(
          "min-h-11 min-w-11 sm:min-h-0 sm:min-w-0",
          className,
        )}
      >
        <CurrentIcon aria-hidden />
        <span className="hidden sm:inline">{currentLabel}</span>
        <ChevronDownIcon className="hidden size-3 sm:block" aria-hidden />
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-modal="false"
            aria-labelledby={headingId}
            data-view-switcher-panel=""
            tabIndex={-1}
            className="fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl"
            style={panelStyle}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id={headingId} className="font-sans text-sm font-semibold">
                  Views
                </h2>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Choose how notes are organized.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close views"
                onClick={() => close(true)}
                className="size-11 sm:size-7"
              >
                <XIcon className="size-4" />
              </Button>
            </div>

            <div
              role="radiogroup"
              aria-label="Workspace view"
              className="mt-3 grid gap-1"
            >
              {VIEW_KINDS.map((kind) => {
                const Icon = VIEW_ICONS[kind];
                const checked = state.kind === kind;

                return (
                  <Button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={`${VIEW_KIND_LABELS[kind]} view`}
                    variant={checked ? "secondary" : "ghost"}
                    onClick={() => selectView(kind)}
                    className="min-h-11 justify-start sm:min-h-10"
                  >
                    <Icon aria-hidden />
                    {VIEW_KIND_LABELS[kind]}
                    {checked && <CheckIcon className="ml-auto size-4" aria-hidden />}
                  </Button>
                );
              })}
            </div>

            <div className="mt-3 space-y-1 border-t pt-3">
              <label
                htmlFor={queryInputId}
                className="text-[11px] font-medium text-muted-foreground"
              >
                Search in view
              </label>
              <Input
                id={queryInputId}
                type="search"
                value={state.filters.query}
                placeholder="Filter notes by title or text"
                onChange={(event) =>
                  updateFilters((filters) => ({
                    ...filters,
                    query: event.target.value,
                  }))
                }
                className="h-11"
              />
            </div>

            <fieldset className="mt-3 border-t pt-3">
              <legend className="text-[11px] font-medium text-muted-foreground">
                Status
              </legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {TASK_STATUSES.map((status) => (
                  <label
                    key={status}
                    className="flex min-h-11 items-center gap-2 rounded-lg border px-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={state.filters.statuses.includes(status)}
                      onChange={() => toggleFilterValue("statuses", status)}
                      className="size-4 accent-[var(--primary)]"
                    />
                    {STATUS_LABELS[status]}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-3 border-t pt-3">
              <legend className="text-[11px] font-medium text-muted-foreground">
                Priority
              </legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {PRIORITIES.map((priority) => (
                  <label
                    key={priority}
                    className="flex min-h-11 items-center gap-2 rounded-lg border px-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={state.filters.priorities.includes(priority)}
                      onChange={() => toggleFilterValue("priorities", priority)}
                      className="size-4 accent-[var(--primary)]"
                    />
                    {PRIORITY_LABELS[priority]}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-3 border-t pt-3">
              <p className="text-[11px] font-medium text-muted-foreground">
                Due date range
              </p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor={rangeFromId}
                    className="text-[11px] text-muted-foreground"
                  >
                    From
                  </label>
                  <Input
                    id={rangeFromId}
                    type="date"
                    value={state.filters.range?.from ?? ""}
                    onChange={(event) =>
                      updateRange(
                        event.target.value,
                        state.filters.range?.to ?? "",
                      )
                    }
                    className="h-11 px-2"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={rangeToId}
                    className="text-[11px] text-muted-foreground"
                  >
                    To
                  </label>
                  <Input
                    id={rangeToId}
                    type="date"
                    value={state.filters.range?.to ?? ""}
                    onChange={(event) =>
                      updateRange(
                        state.filters.range?.from ?? "",
                        event.target.value,
                      )
                    }
                    className="h-11 px-2"
                  />
                </div>
              </div>
            </div>

            <div className="mt-3 grid gap-3 border-t pt-3">
              <div className="space-y-1">
                <label
                  htmlFor={groupSelectId}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Group by
                </label>
                <select
                  id={groupSelectId}
                  value={state.groupBy}
                  onChange={(event) =>
                    setViewState((current) => ({
                      ...current,
                      groupBy: event.target.value as ViewGrouping,
                    }))
                  }
                  className={selectClass}
                >
                  {VIEW_GROUPINGS.map((grouping) => (
                    <option key={grouping} value={grouping}>
                      {VIEW_GROUP_LABELS[grouping]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor={sortSelectId}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Sort
                </label>
                <select
                  id={sortSelectId}
                  value={state.sort}
                  onChange={(event) =>
                    setViewState((current) => ({
                      ...current,
                      sort: event.target.value as ViewSort,
                    }))
                  }
                  className={selectClass}
                >
                  {VIEW_SORTS.map((sort) => (
                    <option key={sort} value={sort}>
                      {VIEW_SORT_LABELS[sort]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={state.filters.includeCompleted}
                  onChange={(event) =>
                    setViewState((current) => ({
                      ...current,
                      filters: {
                        ...current.filters,
                        includeCompleted: event.target.checked,
                      },
                    }))
                  }
                  className="size-5 accent-[var(--primary)]"
                />
                Include completed tasks
              </label>
              <p className="text-[11px] leading-snug text-muted-foreground">
                Tasks, filters, and saved views are live in this browser. Board,
                Calendar, and Table layouts arrive in a later phase.
              </p>
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold">Saved views</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    saveFormOpen ? setSaveFormOpen(false) : openSaveForm()
                  }
                  className="min-h-11 sm:min-h-0"
                >
                  <BookmarkPlusIcon aria-hidden />
                  Save current
                </Button>
              </div>

              {saveFormOpen && (
                <form onSubmit={handleSaveView} className="mt-2 space-y-2">
                  <label htmlFor={saveInputId} className="sr-only">
                    Saved view name
                  </label>
                  <Input
                    ref={saveInputRef}
                    id={saveInputId}
                    value={saveName}
                    onChange={(event) => {
                      setSaveName(event.target.value);
                      setSaveError(null);
                    }}
                    maxLength={40}
                    placeholder="View name"
                    aria-invalid={Boolean(saveError)}
                    aria-describedby={saveError ? `${saveInputId}-error` : undefined}
                    className="h-11"
                  />
                  {saveError && (
                    <p
                      id={`${saveInputId}-error`}
                      role="alert"
                      className="text-[11px] text-destructive"
                    >
                      {saveError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" className="min-h-11 flex-1 sm:min-h-0">
                      Save view
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSaveFormOpen(false);
                        setSaveError(null);
                      }}
                      className="min-h-11 sm:min-h-0"
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}

              {savedViews.length === 0 ? (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  No saved views yet.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {savedViews.map((view) => {
                    const active = state.savedViewId === view.id;
                    const ViewIcon = VIEW_ICONS[view.state.kind];

                    return (
                      <li key={view.id} className="rounded-lg">
                        {renameId === view.id ? (
                          <form
                            onSubmit={(event) => handleRenameView(event, view.id)}
                            className="space-y-2"
                          >
                            <label htmlFor={`rename-${view.id}`} className="sr-only">
                              Rename view {view.name}
                            </label>
                            <Input
                              id={`rename-${view.id}`}
                              autoFocus
                              value={renameName}
                              onChange={(event) => {
                                setRenameName(event.target.value);
                                setRenameError(null);
                              }}
                              maxLength={40}
                              aria-invalid={Boolean(renameError)}
                              className="h-11"
                            />
                            {renameError && (
                              <p role="alert" className="text-[11px] text-destructive">
                                {renameError}
                              </p>
                            )}
                            <div className="flex gap-2">
                              <Button type="submit" size="sm" className="min-h-11 flex-1 sm:min-h-0">
                                Rename
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setRenameId(null);
                                  setRenameError(null);
                                }}
                                className="min-h-11 sm:min-h-0"
                              >
                                Cancel
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant={active ? "secondary" : "ghost"}
                              size="sm"
                              aria-pressed={active}
                              onClick={() => selectSavedView(view.id)}
                              className="min-h-11 min-w-0 flex-1 justify-start sm:min-h-10"
                            >
                              <ViewIcon aria-hidden />
                              <span className="truncate">{view.name}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Rename view ${view.name}`}
                              onClick={() => {
                                setRenameId(view.id);
                                setRenameName(view.name);
                                setRenameError(null);
                              }}
                              className="size-11 sm:size-8"
                            >
                              <PencilIcon className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete view ${view.name}`}
                              onClick={() => deleteView(view.id)}
                              className="size-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:size-8"
                            >
                              <Trash2Icon className="size-4" />
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
