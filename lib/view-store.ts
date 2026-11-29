"use client";

import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

import { PRIORITIES, TASK_STATUSES } from "@/lib/note-properties";

export const VIEW_KINDS = [
  "list",
  "board",
  "calendar",
  "table",
  "tasks",
  "reminders",
] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

export const VIEW_SORTS = [
  "pinned",
  "updated",
  "created",
  "title",
  "due",
  "priority",
  "status",
  "notebook",
  "tags",
] as const;
export type ViewSort = (typeof VIEW_SORTS)[number];

export const VIEW_GROUPINGS = ["status", "notebook", "priority", "none"] as const;
export type ViewGrouping = (typeof VIEW_GROUPINGS)[number];

export const VIEW_DENSITIES = ["comfortable", "dense"] as const;
export type ViewDensity = (typeof VIEW_DENSITIES)[number];

export const VIEW_DENSITY_LABELS: Record<ViewDensity, string> = {
  comfortable: "Comfortable",
  dense: "Dense",
};

export const CARD_FIELDS = [
  "excerpt",
  "notebook",
  "tags",
  "due",
  "images",
  "properties",
  "metadata",
] as const;
export type CardField = (typeof CARD_FIELDS)[number];

export const CARD_FIELD_LABELS: Record<CardField, string> = {
  excerpt: "Excerpt",
  notebook: "Notebook",
  tags: "Tags",
  due: "Due date",
  images: "Images",
  properties: "Property badges",
  metadata: "Word count and updated date",
};

export const BOARD_COLUMN_IDS = [
  "todo",
  "doing",
  "done",
  "canceled",
  "no-status",
] as const;
export type BoardColumnId = (typeof BOARD_COLUMN_IDS)[number];

export const BOARD_COLUMN_LABELS: Record<BoardColumnId, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  canceled: "Canceled",
  "no-status": "No status",
};

export type BoardColumnConfig = {
  columns: BoardColumnId[];
  collapseEmpty: boolean;
};

export const VIEW_KIND_LABELS: Record<ViewKind, string> = {
  list: "List",
  board: "Board",
  calendar: "Calendar",
  table: "Table",
  tasks: "Tasks",
  reminders: "Reminders",
};

export const VIEW_SORT_LABELS: Record<ViewSort, string> = {
  pinned: "Pinned first",
  updated: "Recently updated",
  created: "Recently created",
  title: "Title",
  due: "Due date",
  priority: "Priority",
  status: "Status",
  notebook: "Notebook",
  tags: "Tags",
};

export const VIEW_GROUP_LABELS: Record<ViewGrouping, string> = {
  status: "Status",
  notebook: "Notebook",
  priority: "Priority",
  none: "None",
};

export type ViewFilters = {
  query: string;
  notebooks: string[];
  tags: string[];
  statuses: (typeof TASK_STATUSES)[number][];
  priorities: (typeof PRIORITIES)[number][];
  range: { from: string; to: string } | null;
  includeCompleted: boolean;
};

export type ViewState = {
  version: 1;
  kind: ViewKind;
  defaultKind: ViewKind;
  filters: ViewFilters;
  sort: ViewSort;
  groupBy: ViewGrouping;
  density: ViewDensity;
  cardFields: CardField[];
  boardColumns: BoardColumnConfig;
  savedViewId: string | null;
};

export type SavedView = {
  id: string;
  name: string;
  state: ViewState;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceViewSnapshot = {
  state: ViewState;
  savedViews: SavedView[];
};

export const MAX_SAVED_VIEWS = 50;
export const MAX_SAVED_VIEW_NAME_LENGTH = 40;
export const VIEW_SWITCHER_SAVE_EVENT = "notes:view-switcher-save";
export const VIEW_SWITCHER_APPLY_EVENT = "notes:view-switcher-apply";

const viewKindSchema = z.enum(VIEW_KINDS);
const viewSortSchema = z.enum(VIEW_SORTS);
const viewGroupingSchema = z.enum(VIEW_GROUPINGS);
const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const partialDateSchema = z.union([dateOnlySchema, z.literal("")]);

const viewFiltersSchema = z.object({
  query: z.string(),
  notebooks: z.array(z.string()),
  tags: z.array(z.string()),
  statuses: z.array(z.enum(TASK_STATUSES)),
  priorities: z.array(z.enum(PRIORITIES)),
  range: z
    .object({ from: partialDateSchema, to: partialDateSchema })
    .nullable(),
  includeCompleted: z.boolean(),
});

export function createDefaultBoardColumns(): BoardColumnConfig {
  return { columns: [...BOARD_COLUMN_IDS], collapseEmpty: false };
}

export function createDefaultCardFields(): CardField[] {
  return [...CARD_FIELDS];
}

const cardFieldsSchema = z
  .array(z.enum(CARD_FIELDS))
  .default(createDefaultCardFields)
  .transform((fields) => Array.from(new Set(fields)));

const boardColumnConfigSchema = z
  .object({
    columns: z
      .array(z.enum(BOARD_COLUMN_IDS))
      .default(() => [...BOARD_COLUMN_IDS])
      .transform((columns) => Array.from(new Set(columns)))
      .refine((columns) => columns.length > 0),
    collapseEmpty: z.boolean().default(false),
  })
  .default(createDefaultBoardColumns);

const viewStateSchema = z.object({
  version: z.literal(1),
  kind: viewKindSchema,
  defaultKind: viewKindSchema,
  filters: viewFiltersSchema,
  sort: viewSortSchema,
  groupBy: viewGroupingSchema,
  density: z.enum(VIEW_DENSITIES).default("comfortable"),
  cardFields: cardFieldsSchema,
  boardColumns: boardColumnConfigSchema,
  savedViewId: z.string().nullable(),
});

const savedViewSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().min(1).max(MAX_SAVED_VIEW_NAME_LENGTH),
  state: viewStateSchema,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const viewsChangeEvent = "notes-app:views-change";

export function createDefaultViewState(
  kind: ViewKind = "list",
): ViewState {
  return {
    version: 1,
    kind,
    defaultKind: kind,
    filters: {
      query: "",
      notebooks: [],
      tags: [],
      statuses: [],
      priorities: [],
      range: null,
      includeCompleted: false,
    },
    sort: "pinned",
    groupBy: "status",
    density: "comfortable",
    cardFields: createDefaultCardFields(),
    boardColumns: createDefaultBoardColumns(),
    savedViewId: null,
  };
}

export const DEFAULT_VIEW_STATE = createDefaultViewState();

const SERVER_SNAPSHOT: WorkspaceViewSnapshot = {
  state: DEFAULT_VIEW_STATE,
  savedViews: [],
};

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

// The server snapshot is always the default (list) view because preferences
// live in localStorage. View-dependent UI waits for this client-only snapshot
// before painting so a refresh never flashes the wrong view first.
function subscribeToHydration() {
  return () => {};
}

function getHydrationSnapshot() {
  return true;
}

function getServerHydrationSnapshot() {
  return false;
}

export function parseViewState(value: unknown): ViewState | null {
  const result = viewStateSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function parseSavedViews(value: unknown): SavedView[] {
  if (!Array.isArray(value)) return [];

  const result: SavedView[] = [];
  for (const candidate of value.slice(0, MAX_SAVED_VIEWS)) {
    const parsed = savedViewSchema.safeParse(candidate);
    if (parsed.success) result.push(parsed.data);
  }
  return result;
}

export function normalizeSavedViewName(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, MAX_SAVED_VIEW_NAME_LENGTH);
}

export function viewStateStorageKey(userId: string) {
  return `notes-app:view-state:v1:${userId}`;
}

export function savedViewsStorageKey(userId: string) {
  return `notes-app:saved-views:v1:${userId}`;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  try {
    const raw = getStorage()?.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  try {
    return getStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string | null) {
  try {
    const storage = getStorage();
    if (!storage) return false;
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, value);
    return true;
  } catch {
    // Storage can be unavailable in private browsing or quota-limited.
    return false;
  }
}

function writeJson(key: string, value: unknown) {
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  return writeRaw(key, serialized);
}

const snapshotCache = new Map<string, WorkspaceViewSnapshot>();

function getCachedSnapshot(userId: string): WorkspaceViewSnapshot {
  const cached = snapshotCache.get(userId);
  if (cached) return cached;

  const storedState = parseViewState(readJson(viewStateStorageKey(userId)));
  const snapshot: WorkspaceViewSnapshot = {
    state: storedState ?? createDefaultViewState(),
    savedViews: parseSavedViews(readJson(savedViewsStorageKey(userId))),
  };
  snapshotCache.set(userId, snapshot);
  return snapshot;
}

function invalidateSnapshot(userId: string) {
  snapshotCache.delete(userId);
}

function notifyViewsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(viewsChangeEvent));
}

function commitWorkspace(
  userId: string,
  state: ViewState,
  savedViews: SavedView[],
) {
  const stateKey = viewStateStorageKey(userId);
  const savedViewsKey = savedViewsStorageKey(userId);
  const previousState = readRaw(stateKey);

  if (!writeJson(stateKey, state)) return false;

  if (!writeJson(savedViewsKey, savedViews)) {
    // Keep localStorage internally consistent; the in-memory cache must not
    // claim a state that failed to persist.
    writeRaw(stateKey, previousState);
    return false;
  }

  snapshotCache.set(userId, { state, savedViews });
  notifyViewsChanged();
  return true;
}

function subscribeToWorkspaceViews(
  userId: string,
  onStoreChange: () => void,
) {
  if (typeof window === "undefined") return () => {};

  const handleChange = (event: Event) => {
    if (event instanceof StorageEvent) {
      const stateKey = viewStateStorageKey(userId);
      const viewsKey = savedViewsStorageKey(userId);
      if (event.key !== null && event.key !== stateKey && event.key !== viewsKey) {
        return;
      }
    }
    invalidateSnapshot(userId);
    onStoreChange();
  };

  window.addEventListener(viewsChangeEvent, handleChange);
  window.addEventListener("storage", handleChange);

  return () => {
    window.removeEventListener(viewsChangeEvent, handleChange);
    window.removeEventListener("storage", handleChange);
  };
}

export function readViewState(userId: string) {
  return getCachedSnapshot(userId).state;
}

export function readSavedViews(userId: string) {
  return getCachedSnapshot(userId).savedViews;
}

export function writeViewState(userId: string, state: ViewState) {
  const parsed = parseViewState(state);
  if (!parsed) return false;

  return commitWorkspace(
    userId,
    parsed,
    getCachedSnapshot(userId).savedViews,
  );
}

export function writeSavedViews(userId: string, savedViews: SavedView[]) {
  return commitWorkspace(
    userId,
    getCachedSnapshot(userId).state,
    parseSavedViews(savedViews),
  );
}

function createSavedViewId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function dispatchViewEvent(name: string, detail: unknown) {
  if (typeof window === "undefined") return;
  const event = new Event(name) as Event & { detail?: unknown };
  Object.defineProperty(event, "detail", { value: detail });
  window.dispatchEvent(event);
}

export function requestViewSwitcherSave(filters?: ViewFilters) {
  dispatchViewEvent(VIEW_SWITCHER_SAVE_EVENT, filters ? { filters } : null);
}

export function requestViewApply(filters: ViewFilters) {
  dispatchViewEvent(VIEW_SWITCHER_APPLY_EVENT, { filters });
}

export function readViewEventFilters(event: Event): ViewFilters | null {
  const detail = (event as Event & { detail?: unknown }).detail;
  if (!detail || typeof detail !== "object") return null;
  const candidate = (detail as { filters?: unknown }).filters;
  if (!candidate || typeof candidate !== "object") return null;
  const parsed = viewFiltersSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

export type WorkspaceView = {
  state: ViewState;
  savedViews: SavedView[];
  /** False during SSR/hydration while the stored view is still unavailable. */
  hydrated: boolean;
  setViewState: (
    next: ViewState | ((current: ViewState) => ViewState),
  ) => void;
  setKind: (kind: ViewKind) => void;
  setDefaultView: (kind: ViewKind) => void;
  resetView: () => void;
  applySavedView: (id: string) => boolean;
  saveView: (name: string, filters?: ViewFilters) => SavedView | null;
  renameView: (id: string, name: string) => boolean;
  deleteView: (id: string) => void;
};

export function useWorkspaceView(userId: string): WorkspaceView {
  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      subscribeToWorkspaceViews(userId, onStoreChange),
    [userId],
  );
  const getSnapshot = useCallback(
    () => getCachedSnapshot(userId),
    [userId],
  );
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydrationSnapshot,
    getServerHydrationSnapshot,
  );

  const setViewState = useCallback<WorkspaceView["setViewState"]>(
    (next) => {
      const current = readViewState(userId);
      const resolved = typeof next === "function" ? next(current) : next;
      writeViewState(userId, resolved);
    },
    [userId],
  );

  const setKind = useCallback(
    (kind: ViewKind) => {
      setViewState((current) => ({ ...current, kind, savedViewId: null }));
    },
    [setViewState],
  );

  const setDefaultView = useCallback(
    (kind: ViewKind) => {
      setViewState((current) => ({
        ...current,
        kind,
        defaultKind: kind,
        savedViewId: null,
      }));
    },
    [setViewState],
  );

  const resetView = useCallback(() => {
    setViewState((current) => createDefaultViewState(current.defaultKind));
  }, [setViewState]);

  const applySavedView = useCallback(
    (id: string) => {
      const target = readSavedViews(userId).find((view) => view.id === id);
      if (!target) return false;

      const current = readViewState(userId);
      writeViewState(userId, {
        ...target.state,
        defaultKind: current.defaultKind,
        savedViewId: target.id,
      });
      dispatchViewEvent(VIEW_SWITCHER_APPLY_EVENT, {
        filters: target.state.filters,
      });
      return true;
    },
    [userId],
  );

  const saveView = useCallback(
    (name: string, filters?: ViewFilters) => {
      const normalized = normalizeSavedViewName(name);
      if (!normalized) return null;

      const currentState = readViewState(userId);
      const parsedFilters = filters
        ? viewFiltersSchema.safeParse(filters)
        : null;
      const nextState = parsedFilters?.success
        ? { ...currentState, filters: parsedFilters.data }
        : currentState;
      const existing = readSavedViews(userId);
      if (existing.length >= MAX_SAVED_VIEWS) return null;

      const now = new Date().toISOString();
      const view: SavedView = {
        id: createSavedViewId(),
        name: normalized,
        state: { ...nextState, savedViewId: null },
        createdAt: now,
        updatedAt: now,
      };

      if (
        !commitWorkspace(
          userId,
          { ...nextState, savedViewId: view.id },
          [view, ...existing],
        )
      ) {
        return null;
      }
      return view;
    },
    [userId],
  );

  const renameView = useCallback(
    (id: string, name: string) => {
      const normalized = normalizeSavedViewName(name);
      if (!normalized) return false;

      const savedViews = readSavedViews(userId);
      const target = savedViews.find((view) => view.id === id);
      if (!target) return false;

      const next = savedViews.map((view) =>
        view.id === id
          ? { ...view, name: normalized, updatedAt: new Date().toISOString() }
          : view,
      );
      return commitWorkspace(userId, readViewState(userId), next);
    },
    [userId],
  );

  const deleteView = useCallback(
    (id: string) => {
      const savedViews = readSavedViews(userId).filter((view) => view.id !== id);
      const current = readViewState(userId);
      commitWorkspace(
        userId,
        current.savedViewId === id
          ? { ...current, savedViewId: null }
          : current,
        savedViews,
      );
    },
    [userId],
  );

  return {
    state: snapshot.state,
    savedViews: snapshot.savedViews,
    hydrated,
    setViewState,
    setKind,
    setDefaultView,
    resetView,
    applySavedView,
    saveView,
    renameView,
    deleteView,
  };
}
