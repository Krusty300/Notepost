import type { ImportedNote } from "@/lib/notes-files";

export const IMPORT_CONFLICT_STRATEGIES = ["skip", "update", "rename"] as const;

export type ImportConflictStrategy =
  (typeof IMPORT_CONFLICT_STRATEGIES)[number];

export type ExistingNoteTitle = {
  id: string;
  title: string;
};

export type ImportConflict = {
  index: number;
  title: string;
  existingId: string | null;
};

export type ImportResolution = {
  create: ImportedNote[];
  update: Array<{ id: string; note: ImportedNote }>;
  skipped: number;
  renamed: number;
  conflicts: ImportConflict[];
};

export type ImportOutcome = {
  createCount: number;
  updateCount: number;
  skippedCount: number;
  renamedCount: number;
};

export type ImportPreviewResponse = {
  total: number;
  conflicts: ImportConflict[];
  imageCount: number;
  tags: string[];
  outcomes: Record<ImportConflictStrategy, ImportOutcome>;
};

export function outcomeFromResolution(resolution: ImportResolution): ImportOutcome {
  return {
    createCount: resolution.create.length,
    updateCount: resolution.update.length,
    skippedCount: resolution.skipped,
    renamedCount: resolution.renamed,
  };
}

export function normalizeImportTitle(title: string) {
  return title.trim().toLocaleLowerCase();
}

function titleWithSuffix(title: string, suffix: string) {
  const base = title.trim().slice(0, 200) || "Untitled note";
  const room = Math.max(1, 200 - suffix.length);
  return `${base.slice(0, room).trimEnd()}${suffix}`;
}

function uniqueImportTitle(title: string, used: Set<string>) {
  let counter = 2;
  let candidate = titleWithSuffix(title, ` (import ${counter})`);

  while (used.has(normalizeImportTitle(candidate))) {
    counter += 1;
    candidate = titleWithSuffix(title, ` (import ${counter})`);
  }

  return candidate;
}

export function resolveImportNotes(
  notes: ImportedNote[],
  existing: ExistingNoteTitle[],
  strategy: ImportConflictStrategy,
): ImportResolution {
  const idByTitle = new Map<string, string>();
  const usedTitles = new Set<string>();

  for (const note of existing) {
    const key = normalizeImportTitle(note.title);
    if (key && !idByTitle.has(key)) idByTitle.set(key, note.id);
    usedTitles.add(key);
  }

  const result: ImportResolution = {
    create: [],
    update: [],
    skipped: 0,
    renamed: 0,
    conflicts: [],
  };

  notes.forEach((note, index) => {
    const key = normalizeImportTitle(note.title);
    const existingId = idByTitle.get(key) ?? null;
    const isDuplicate = usedTitles.has(key);

    if (existingId || isDuplicate) {
      result.conflicts.push({ index, title: note.title, existingId });

      if (strategy === "skip") {
        result.skipped += 1;
        return;
      }

      if (strategy === "update" && existingId) {
        result.update.push({ id: existingId, note });
        return;
      }
    }

    if (isDuplicate || (existingId && strategy === "rename")) {
      const renamed = uniqueImportTitle(note.title, usedTitles);
      result.create.push({ ...note, title: renamed });
      usedTitles.add(normalizeImportTitle(renamed));
      result.renamed += 1;
      return;
    }

    result.create.push(note);
    usedTitles.add(key);
  });

  return result;
}
