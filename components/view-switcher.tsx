"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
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
  ChevronUpIcon,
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
import { Checkbox, CheckboxRow } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { DateRangeField } from "@/components/ui/date-time-field";
import { Input } from "@/components/ui/input";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import { hasOpenOverlay } from "@/lib/overlay-guards";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { cn } from "@/lib/utils";
import { PRIORITIES, TASK_STATUSES } from "@/lib/note-properties";
import {
  BOARD_COLUMN_IDS,
  BOARD_COLUMN_LABELS,
  CARD_FIELDS,
  CARD_FIELD_LABELS,
  VIEW_DENSITIES,
  VIEW_DENSITY_LABELS,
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
  type BoardColumnId,
  type CardField,
  type ViewDensity,
  type ViewFilters,
  type ViewGrouping,
  type ViewKind,
  type ViewSort,
} from "@/lib/view-store";

type ViewSwitcherProps = {
  userId: string;
  className?: string;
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

const GROUP_COMBOBOX_OPTIONS = VIEW_GROUPINGS.map((grouping) => ({
  value: grouping,
  label: VIEW_GROUP_LABELS[grouping],
}));

const SORT_COMBOBOX_OPTIONS = VIEW_SORTS.map((sort) => ({
  value: sort,
  label: VIEW_SORT_LABELS[sort],
}));

const DENSITY_COMBOBOX_OPTIONS = VIEW_DENSITIES.map((density) => ({
  value: density,
  label: VIEW_DENSITY_LABELS[density],
}));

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
    hydrated,
    setViewState,
    setKind,
    applySavedView,
    saveView,
    renameView,
    deleteView,
  } = useWorkspaceView(userId);

  const [open, setOpen] = useState(false);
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
  const densitySelectId = useId();
  const queryInputId = useId();
  const saveInputId = useId();

  const { style } = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef,
    active: open,
    width: 336,
    maxHeight: 10000,
    align: "end",
    offset: 8,
  });
  useBodyScrollLock(open);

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

  const toggleCardField = useCallback(
    (field: CardField) => {
      setViewState((current) => ({
        ...current,
        cardFields: current.cardFields.includes(field)
          ? current.cardFields.filter((item) => item !== field)
          : CARD_FIELDS.filter(
              (item) => item === field || current.cardFields.includes(item),
            ),
      }));
    },
    [setViewState],
  );

  const toggleBoardColumn = useCallback(
    (id: BoardColumnId) => {
      setViewState((current) => {
        const columns = current.boardColumns.columns;
        const enabled = columns.includes(id);
        // A board must always leave at least one place for a card to land.
        if (enabled && columns.length === 1) return current;
        return {
          ...current,
          boardColumns: {
            ...current.boardColumns,
            columns: enabled
              ? columns.filter((column) => column !== id)
              : BOARD_COLUMN_IDS.filter(
                  (column) => column === id || columns.includes(column),
                ),
          },
        };
      });
    },
    [setViewState],
  );

  const moveBoardColumn = useCallback(
    (index: number, direction: -1 | 1) => {
      setViewState((current) => {
        const columns = [...current.boardColumns.columns];
        const target = index + direction;
        if (index < 0 || target < 0 || target >= columns.length) return current;
        [columns[index], columns[target]] = [columns[target], columns[index]];
        return {
          ...current,
          boardColumns: { ...current.boardColumns, columns },
        };
      });
    },
    [setViewState],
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

  useFocusTrap({
    ref: panelRef,
    active: open,
    autoFocus: false,
    onEscape: () => close(true),
  });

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
      // Combobox panels are portaled outside the switcher dialog.
      if (
        target instanceof Element &&
        target.closest("[data-combobox-panel], [data-combobox-trigger]")
      ) {
        return;
      }
      close(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [close, open]);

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
        hasOpenOverlay(document)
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

  // Avoid showing the server's default "List" label while localStorage is
  // still being read. Keep the same control footprint to prevent a jump.
  if (!hydrated) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-view-switcher=""
        aria-label="Change view"
        disabled
        className={cn(
          "min-h-11 min-w-11 sm:min-h-0 sm:min-w-0 disabled:opacity-100",
          className,
        )}
      >
        <Columns3Icon aria-hidden />
        <span className="hidden sm:inline">Views</span>
        <ChevronDownIcon className="hidden size-3 sm:block" aria-hidden />
      </Button>
    );
  }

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
          <ScrollSlider
            as="div"
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-modal="false"
            aria-labelledby={headingId}
            data-view-switcher-panel=""
            data-focus-trap=""
            tabIndex={-1}
            className="fixed z-[80] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl"
            style={style}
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
                    <Checkbox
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
                    <Checkbox
                      checked={state.filters.priorities.includes(priority)}
                      onChange={() => toggleFilterValue("priorities", priority)}
                      className="size-4 accent-[var(--primary)]"
                    />
                    {PRIORITY_LABELS[priority]}
                  </label>
                ))}
              </div>
            </fieldset>

            <DateRangeField
              label="Due date range"
              value={{
                from: state.filters.range?.from ?? "",
                to: state.filters.range?.to ?? "",
              }}
              onChange={({ from, to }) => updateRange(from, to)}
              className="mt-3 border-t pt-3"
            />

            <div className="mt-3 grid gap-3 border-t pt-3">
              <div className="space-y-1">
                <label
                  htmlFor={groupSelectId}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Group by
                </label>
                <Combobox
                  id={groupSelectId}
                  label="Group by"
                  value={state.groupBy}
                  onValueChange={(value) =>
                    setViewState((current) => ({
                      ...current,
                      groupBy: value as ViewGrouping,
                    }))
                  }
                  options={GROUP_COMBOBOX_OPTIONS}
                  className="rounded-lg"
                  searchPlaceholder="Search grouping options"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor={sortSelectId}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Sort
                </label>
                <Combobox
                  id={sortSelectId}
                  label="Sort"
                  value={state.sort}
                  onValueChange={(value) =>
                    setViewState((current) => ({
                      ...current,
                      sort: value as ViewSort,
                    }))
                  }
                  options={SORT_COMBOBOX_OPTIONS}
                  className="rounded-lg"
                  searchPlaceholder="Search sort options"
                />
              </div>
              <CheckboxRow
                label="Include completed tasks"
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
                inputClassName="accent-[var(--primary)]"
              />
              <p className="text-[11px] leading-snug text-muted-foreground">
                Tasks, filters, saved views, Board, Calendar, and Table layouts
                are live in this browser.
              </p>
            </div>

            <div className="mt-3 grid gap-3 border-t pt-3">
              <div className="space-y-1">
                <label
                  htmlFor={densitySelectId}
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Card density
                </label>
                <Combobox
                  id={densitySelectId}
                  label="Card density"
                  value={state.density}
                  onValueChange={(value) =>
                    setViewState((current) => ({
                      ...current,
                      density: value as ViewDensity,
                    }))
                  }
                  options={DENSITY_COMBOBOX_OPTIONS}
                  className="rounded-lg"
                  searchPlaceholder="Search density options"
                />
              </div>

              <fieldset>
                <legend className="text-[11px] font-medium text-muted-foreground">
                  Card fields
                </legend>
                <div className="mt-1 grid gap-1">
                  {CARD_FIELDS.map((field) => (
                    <CheckboxRow
                      key={field}
                      label={CARD_FIELD_LABELS[field]}
                      checked={state.cardFields.includes(field)}
                      onChange={() => toggleCardField(field)}
                      inputClassName="accent-[var(--primary)]"
                    />
                  ))}
                </div>
              </fieldset>

              {state.kind === "board" ? (
                <fieldset className="border-t pt-3">
                  <legend className="text-[11px] font-medium text-muted-foreground">
                    Board columns
                  </legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {BOARD_COLUMN_IDS.map((id) => (
                      <label
                        key={id}
                        className="flex min-h-11 items-center gap-2 rounded-lg border px-2 text-xs"
                      >
                        <Checkbox
                          checked={state.boardColumns.columns.includes(id)}
                          onChange={() => toggleBoardColumn(id)}
                          className="size-4 accent-[var(--primary)]"
                        />
                        {BOARD_COLUMN_LABELS[id]}
                      </label>
                    ))}
                  </div>
                  <ul className="mt-2 grid gap-1">
                    {state.boardColumns.columns.map((id, index) => (
                      <li
                        key={id}
                        className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {BOARD_COLUMN_LABELS[id]}
                        </span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Move ${BOARD_COLUMN_LABELS[id]} column up`}
                          disabled={index === 0}
                          onClick={() => moveBoardColumn(index, -1)}
                          className="size-11 md:size-8"
                        >
                          <ChevronUpIcon className="size-4" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Move ${BOARD_COLUMN_LABELS[id]} column down`}
                          disabled={index === state.boardColumns.columns.length - 1}
                          onClick={() => moveBoardColumn(index, 1)}
                          className="size-11 md:size-8"
                        >
                          <ChevronDownIcon className="size-4" aria-hidden />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <CheckboxRow
                    label="Collapse empty columns"
                    checked={state.boardColumns.collapseEmpty}
                    onChange={(event) =>
                      setViewState((current) => ({
                        ...current,
                        boardColumns: {
                          ...current.boardColumns,
                          collapseEmpty: event.target.checked,
                        },
                      }))
                    }
                    inputClassName="accent-[var(--primary)]"
                  />
                </fieldset>
              ) : null}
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
          </ScrollSlider>,
          document.body,
        )}
    </>
  );
}
