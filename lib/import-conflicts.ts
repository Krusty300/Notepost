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

export type ImportResolutionStep =
  | { action: "skip"; conflict: ImportConflict }
  | { action: "update"; id: string; note: ImportedNote; conflict: ImportConflict }
  | {
      action: "create";
      note: ImportedNote;
      renamed: boolean;
      conflict: ImportConflict | null;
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

/**
 * Keeps conflict state between calls so a streaming import can resolve notes
 * one at a time with the same rules as a whole-file import.
 */
export function createImportResolver(
  existing: ExistingNoteTitle[],
  strategy: ImportConflictStrategy,
) {
  const idByTitle = new Map<string, string>();
  const usedTitles = new Set<string>();

  for (const note of existing) {
    const key = normalizeImportTitle(note.title);
    if (key && !idByTitle.has(key)) idByTitle.set(key, note.id);
    usedTitles.add(key);
  }

  return function resolveNote(
    note: ImportedNote,
    index = 0,
  ): ImportResolutionStep {
    const key = normalizeImportTitle(note.title);
    const existingId = idByTitle.get(key) ?? null;
    const isDuplicate = usedTitles.has(key);
    const conflict: ImportConflict | null =
      existingId || isDuplicate
        ? { index, title: note.title, existingId }
        : null;

    if (conflict) {
      if (strategy === "skip") return { action: "skip", conflict };

      if (strategy === "update" && existingId) {
        return { action: "update", id: existingId, note, conflict };
      }
    }

    if (isDuplicate || (existingId && strategy === "rename")) {
      const renamed = uniqueImportTitle(note.title, usedTitles);
      usedTitles.add(normalizeImportTitle(renamed));
      return { action: "create", note: { ...note, title: renamed }, renamed: true, conflict };
    }

    usedTitles.add(key);
    return { action: "create", note, renamed: false, conflict };
  };
}

export function resolveImportNotes(
  notes: ImportedNote[],
  existing: ExistingNoteTitle[],
  strategy: ImportConflictStrategy,
): ImportResolution {
  const resolveNote = createImportResolver(existing, strategy);
  const result: ImportResolution = {
    create: [],
    update: [],
    skipped: 0,
    renamed: 0,
    conflicts: [],
  };

  notes.forEach((note, index) => {
    const step = resolveNote(note, index);

    if (step.conflict) result.conflicts.push(step.conflict);

    if (step.action === "skip") {
      result.skipped += 1;
      return;
    }

    if (step.action === "update") {
      result.update.push({ id: step.id, note: step.note });
      return;
    }

    result.create.push(step.note);
    if (step.renamed) result.renamed += 1;
  });

  return result;
}
