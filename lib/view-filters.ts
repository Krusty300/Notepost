import {
  NOTE_KIND_PROPERTY_KEYS,
  PRIORITIES,
  TASK_STATUSES,
  effectiveRemindAt,
  isCompletedTask,
  isScheduleComplete,
  isReminderOverdue,
  localDateString,
  readNoteProperties,
  resolveNoteKind,
  visibleTags,
  type NoteKind,
  type Priority,
  type TaskStatus,
} from "@/lib/note-properties";
import {
  NOTE_SORTS,
  UNORGANIZED_NOTEBOOK,
  type Note,
  type NoteSort,
  type Notebook,
} from "@/lib/notes-shared";
import { hasTag } from "@/lib/tag-manager";
import type { ViewFilters, ViewGrouping, ViewSort } from "@/lib/view-store";

export type NoteViewGroup = {
  id: string;
  label: string;
  notes: Note[];
};

export type ViewFilterOptions = {
  /** Only the Tasks view hides completed notes; every other view keeps them visible. */
  hideCompleted?: boolean;
  /** Restricts a view to one note kind without changing the saved filters. */
  kind?: NoteKind;
};

const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  doing: "In progress",
  done: "Done",
  canceled: "Canceled",
};

const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

function sortByBaseMode(notes: Note[], mode: NoteSort) {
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

export function matchesViewFilters(
  note: Note,
  filters: ViewFilters,
  options: ViewFilterOptions = {},
) {
  const properties = readNoteProperties(note.tags);
  const kind = resolveNoteKind(note.tags);
  const allowed = new Set(NOTE_KIND_PROPERTY_KEYS[kind]);
  const query = filters.query.trim().toLocaleLowerCase();

  if (options.kind && kind !== options.kind) return false;

  if (
    query &&
    !`${note.title} ${note.content}`
      .toLocaleLowerCase()
      .includes(query)
  ) {
    return false;
  }

  if (filters.notebooks.length > 0) {
    const notebookKey = note.notebookId ?? UNORGANIZED_NOTEBOOK;
    if (!filters.notebooks.includes(notebookKey)) return false;
  }

  if (filters.tags.some((tag) => !hasTag(note.tags, tag))) return false;
  if (
    filters.statuses.length > 0 &&
    (!allowed.has("status") ||
      !properties.status ||
      !filters.statuses.includes(properties.status))
  ) {
    return false;
  }
  if (
    filters.priorities.length > 0 &&
    (!allowed.has("priority") ||
      !properties.priority ||
      !filters.priorities.includes(properties.priority))
  ) {
    return false;
  }

  if (filters.range?.from && filters.range.to) {
    const dateValue =
      kind === "reminder"
        ? effectiveRemindAt(properties)
        : (properties.due?.value ?? null);
    const day = dateValue?.slice(0, 10) ?? "";
    if (!day || day < filters.range.from || day > filters.range.to) {
      return false;
    }
  }

  if (
    options.hideCompleted !== false &&
    !filters.includeCompleted &&
    isCompletedTask(properties)
  ) {
    return false;
  }

  return true;
}

export function filterViewNotes(
  notes: Note[],
  filters: ViewFilters,
  options: ViewFilterOptions = {},
) {
  return notes.filter((note) => matchesViewFilters(note, filters, options));
}

const priorityRank: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const statusRank: Record<TaskStatus, number> = {
  todo: 0,
  doing: 1,
  done: 2,
  canceled: 3,
};

export function sortViewNotes(notes: Note[], sort: ViewSort) {
  if ((NOTE_SORTS as readonly string[]).includes(sort)) {
    return sortByBaseMode(notes, sort as NoteSort);
  }

  const sorted = [...notes];

  if (sort === "due") {
    return sorted.sort((a, b) => {
      const leftProperties = readNoteProperties(a.tags);
      const rightProperties = readNoteProperties(b.tags);
      const left =
        leftProperties.kind === "reminder"
          ? (effectiveRemindAt(leftProperties) ?? "")
          : (leftProperties.due?.value ?? "");
      const right =
        rightProperties.kind === "reminder"
          ? (effectiveRemindAt(rightProperties) ?? "")
          : (rightProperties.due?.value ?? "");
      if (!left && !right) return b.updatedAt.localeCompare(a.updatedAt);
      if (!left) return 1;
      if (!right) return -1;
      return (
        left.localeCompare(right) || b.updatedAt.localeCompare(a.updatedAt)
      );
    });
  }

  if (sort === "priority") {
    return sorted.sort((a, b) => {
      const left = readNoteProperties(a.tags).priority;
      const right = readNoteProperties(b.tags).priority;
      const leftRank = left ? priorityRank[left] : 3;
      const rightRank = right ? priorityRank[right] : 3;
      return (
        leftRank - rightRank || b.updatedAt.localeCompare(a.updatedAt)
      );
    });
  }

  if (sort === "notebook") {
    return sorted.sort(
      (a, b) =>
        (a.notebookId ?? "").localeCompare(b.notebookId ?? "") ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  }

  if (sort === "tags") {
    return sorted.sort((a, b) => {
      const left = visibleTags(a.tags).join(" ").toLocaleLowerCase();
      const right = visibleTags(b.tags).join(" ").toLocaleLowerCase();
      return left.localeCompare(right) || b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  return sorted.sort((a, b) => {
    const left = readNoteProperties(a.tags).status;
    const right = readNoteProperties(b.tags).status;
    const leftRank = left ? statusRank[left] : 4;
    const rightRank = right ? statusRank[right] : 4;
    return leftRank - rightRank || b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function groupViewNotes(
  notes: Note[],
  groupBy: ViewGrouping,
  notebooks: Notebook[],
): NoteViewGroup[] {
  if (groupBy === "none") {
    return notes.length > 0
      ? [{ id: "all", label: "All tasks", notes }]
      : [];
  }

  if (groupBy === "status") {
    return [
      ...TASK_STATUSES.map((status) => ({
        id: status,
        label: STATUS_LABELS[status],
        notes: notes.filter(
          (note) => readNoteProperties(note.tags).status === status,
        ),
      })),
      {
        id: "no-status",
        label: "No status",
        notes: notes.filter(
          (note) => readNoteProperties(note.tags).status === null,
        ),
      },
    ].filter((group) => group.notes.length > 0);
  }

  if (groupBy === "priority") {
    return [
      ...PRIORITIES.map((priority) => ({
        id: priority,
        label: PRIORITY_LABELS[priority],
        notes: notes.filter(
          (note) => readNoteProperties(note.tags).priority === priority,
        ),
      })),
      {
        id: "no-priority",
        label: "No priority",
        notes: notes.filter(
          (note) => readNoteProperties(note.tags).priority === null,
        ),
      },
    ].filter((group) => group.notes.length > 0);
  }

  return [
    ...notebooks.map((notebook) => ({
      id: notebook.id,
      label: notebook.name,
      notes: notes.filter((note) => note.notebookId === notebook.id),
    })),
    {
      id: UNORGANIZED_NOTEBOOK,
      label: "Unorganized",
      notes: notes.filter((note) => note.notebookId === null),
    },
  ].filter((group) => group.notes.length > 0);
}

type AgendaGroup = {
  id: string;
  label: string;
  order: number;
  notes: Note[];
};

const AGENDA_DAY_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
});

function agendaDayLabel(day: string, now: Date) {
  if (day === localDateString(now)) return "Today";
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (day === localDateString(tomorrow)) return "Tomorrow";
  return AGENDA_DAY_FORMAT.format(new Date(`${day}T12:00:00`));
}

/** Chronological reminder agenda with urgency buckets and a done section. */
export function groupReminderAgenda(
  notes: Note[],
  now = new Date(),
): NoteViewGroup[] {
  const groups = new Map<string, AgendaGroup>();

  function add(id: string, label: string, order: number, note: Note) {
    const group = groups.get(id) ?? { id, label, order, notes: [] };
    group.notes.push(note);
    groups.set(id, group);
  }

  for (const note of notes) {
    const properties = readNoteProperties(note.tags);

    if (isScheduleComplete(properties, now)) {
      add("done", "Done", 5, note);
      continue;
    }
    if (!properties.remindAt) {
      add("unscheduled", "No reminder date", 4, note);
      continue;
    }
    if (isReminderOverdue(properties, now)) {
      add("overdue", "Overdue", 0, note);
      continue;
    }

    const day = effectiveRemindAt(properties)?.slice(0, 10) ?? "";
    add(`date:${day}`, agendaDayLabel(day, now), 1, note);
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.id.localeCompare(b.id);
    })
    .map((group) => ({
      id: group.id,
      label: group.label,
      notes: [...group.notes].sort((a, b) => {
        const left = effectiveRemindAt(readNoteProperties(a.tags)) ?? "";
        const right = effectiveRemindAt(readNoteProperties(b.tags)) ?? "";
        return (
          left.localeCompare(right) || b.updatedAt.localeCompare(a.updatedAt)
        );
      }),
    }));
}
