import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_SAVED_VIEWS,
  createDefaultViewState,
  normalizeSavedViewName,
  parseSavedViews,
  parseViewState,
  readSavedViews,
  readViewEventFilters,
  readViewState,
  savedViewsStorageKey,
  viewStateStorageKey,
  writeSavedViews,
  writeViewState,
} from "@/lib/view-store";

class MemoryStorage implements Storage {
  private values = new Map<string, string>();

  get length() {
    return this.values.size;
  }

  clear() {
    this.values.clear();
  }

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  key(index: number) {
    return Array.from(this.values.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  setItem(key: string, value: string) {
    this.values.set(key, String(value));
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("view state parsing", () => {
  it("accepts a valid versioned view state", () => {
    const state = createDefaultViewState("board");
    expect(parseViewState(state)).toEqual(state);
  });

  it("rejects unknown versions, kinds, and malformed filters", () => {
    expect(parseViewState({ ...createDefaultViewState(), version: 2 })).toBeNull();
    expect(parseViewState({ ...createDefaultViewState(), kind: "gallery" })).toBeNull();
    expect(
      parseViewState({
        ...createDefaultViewState(),
        filters: { range: { from: "yesterday", to: "today" } },
      }),
    ).toBeNull();
  });

  it("normalizes older states that predate layout preferences", () => {
    const legacy = {
      version: 1,
      kind: "board",
      defaultKind: "board",
      filters: createDefaultViewState().filters,
      sort: "pinned",
      groupBy: "status",
      savedViewId: null,
    };

    expect(parseViewState(legacy)).toEqual(createDefaultViewState("board"));
  });

  it("creates independent default states", () => {
    const first = createDefaultViewState();
    const second = createDefaultViewState();

    first.filters.tags.push("work");
    second.cardFields.pop();
    second.boardColumns.columns.pop();
    expect(second.filters.tags).toEqual([]);
    expect(first.cardFields).toHaveLength(7);
    expect(first.boardColumns.columns).toHaveLength(5);
  });

  it("allows an incomplete due range while a date input is edited", () => {
    const state = {
      ...createDefaultViewState(),
      filters: {
        ...createDefaultViewState().filters,
        range: { from: "2026-11-30", to: "" },
      },
    };

    expect(parseViewState(state)).toEqual(state);
  });

  it("reads filter details from plain view events", () => {
    const event = new Event("notes:view-switcher-save");
    Object.defineProperty(event, "detail", {
      value: { filters: { ...createDefaultViewState().filters, query: "task" } },
    });

    expect(readViewEventFilters(event)?.query).toBe("task");
    expect(readViewEventFilters(new Event("notes:view-switcher-save"))).toBeNull();
  });
});

describe("saved view parsing", () => {
  it("drops malformed saved views and caps the list", () => {
    const state = createDefaultViewState();
    const base = {
      id: "view-1",
      name: "Work board",
      state,
      createdAt: "2026-11-26T00:00:00.000Z",
      updatedAt: "2026-11-26T00:00:00.000Z",
    };

    expect(parseSavedViews([base, { ...base, name: "" }])).toEqual([base]);
    expect(
      parseSavedViews(
        Array.from({ length: MAX_SAVED_VIEWS + 10 }, (_, index) => ({
          ...base,
          id: `view-${index}`,
        })),
      ),
    ).toHaveLength(MAX_SAVED_VIEWS);
  });

  it("normalizes saved view names", () => {
    expect(normalizeSavedViewName("  Work   board  ")).toBe("Work board");
    expect(normalizeSavedViewName("x".repeat(100))).toHaveLength(40);
  });
});

describe("local view persistence", () => {
  it("round-trips state and saved views for a user", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", {
      localStorage: storage,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    });

    const userId = `view-store-user-${Date.now()}`;
    const state = { ...createDefaultViewState("table"), savedViewId: "view-1" };
    const savedView = {
      id: "view-1",
      name: "Table work",
      state: createDefaultViewState("table"),
      createdAt: "2026-11-26T00:00:00.000Z",
      updatedAt: "2026-11-26T00:00:00.000Z",
    };

    writeViewState(userId, state);
    writeSavedViews(userId, [savedView]);

    expect(readViewState(userId)).toEqual(state);
    expect(readSavedViews(userId)).toEqual([savedView]);
    expect(storage.getItem(viewStateStorageKey(userId))).toContain('"table"');
    expect(storage.getItem(savedViewsStorageKey(userId))).toContain("Table work");
  });

  it("does not commit a view when localStorage rejects the write", () => {
    class RejectingStorage extends MemoryStorage {
      override setItem() {
        throw new Error("Quota exceeded");
      }
    }

    const dispatchEvent = vi.fn(() => true);
    vi.stubGlobal("window", {
      localStorage: new RejectingStorage(),
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent,
    });

    const userId = `failed-view-user-${Date.now()}`;
    const state = createDefaultViewState("table");

    expect(readViewState(userId)).toEqual(createDefaultViewState());
    expect(writeViewState(userId, state)).toBe(false);
    expect(readViewState(userId)).toEqual(createDefaultViewState());
    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it("falls back to defaults and ignores invalid persisted values", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", {
      localStorage: storage,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
    });

    const userId = `invalid-view-user-${Date.now()}`;
    storage.setItem(viewStateStorageKey(userId), "{not json");
    storage.setItem(savedViewsStorageKey(userId), "null");

    expect(readViewState(userId)).toEqual(createDefaultViewState());
    expect(readSavedViews(userId)).toEqual([]);
  });
});
