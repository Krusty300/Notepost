/** Lightweight line diff and revision summaries for version history. */

export type DiffLineType = "context" | "added" | "removed";

export type DiffLine = {
  type: DiffLineType;
  text: string;
};

type Snapshot = {
  title: string;
  content: string;
  tags: string[];
};

const MAX_LCS_CELLS = 900_000;

function splitLines(value: string) {
  return value.replace(/\r\n/g, "\n").split("\n");
}

function lineByLineDiff(before: string[], after: string[]): DiffLine[] {
  const rows: DiffLine[] = [];
  const length = Math.max(before.length, after.length);

  for (let index = 0; index < length; index += 1) {
    if (index < before.length && index < after.length) {
      if (before[index] === after[index]) {
        rows.push({ type: "context", text: before[index] });
        continue;
      }
      rows.push({ type: "removed", text: before[index] });
      rows.push({ type: "added", text: after[index] });
      continue;
    }
    if (index < before.length) {
      rows.push({ type: "removed", text: before[index] });
    } else {
      rows.push({ type: "added", text: after[index] });
    }
  }

  return rows;
}

/** Added/removed/context lines using an LCS walk for reasonably sized notes. */
export function diffNoteLines(before: string, after: string): DiffLine[] {
  const left = splitLines(before);
  const right = splitLines(after);

  if ((left.length + 1) * (right.length + 1) > MAX_LCS_CELLS) {
    return lineByLineDiff(left, right);
  }

  const width = right.length + 1;
  const table = new Uint32Array((left.length + 1) * width);

  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      const cell = i * width + j;
      table[cell] =
        left[i] === right[j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }

  const rows: DiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      rows.push({ type: "context", text: left[i] });
      i += 1;
      j += 1;
    } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      rows.push({ type: "removed", text: left[i] });
      i += 1;
    } else {
      rows.push({ type: "added", text: right[j] });
      j += 1;
    }
  }

  while (i < left.length) {
    rows.push({ type: "removed", text: left[i] });
    i += 1;
  }
  while (j < right.length) {
    rows.push({ type: "added", text: right[j] });
    j += 1;
  }

  return rows;
}

function sameTags(left: string[], right: string[]) {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((tag, index) => tag === b[index]);
}

/** Human-readable changes between an older snapshot and a newer one. */
export function summarizeNoteChanges(before: Snapshot, after: Snapshot) {
  const changes: string[] = [];
  if (before.title !== after.title) changes.push("Title changed");
  if (!sameTags(before.tags, after.tags)) changes.push("Tags changed");
  if (before.content !== after.content) changes.push("Content changed");
  return changes;
}
