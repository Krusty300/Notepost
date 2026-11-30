"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarDaysIcon,
  PinIcon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { NoteActionsTrigger } from "@/components/note-actions-trigger";
import { NoteBulkSelect } from "@/components/note-bulk-select";
import { NoteImageThumb } from "@/components/note-image-thumb";
import { NoteTagBadges } from "@/components/note-tag-badges";
import {
  NoteTitleLink,
  type NotePreviewLinkHandlers,
} from "@/components/note-title-link";
import { OpenNoteButton } from "@/components/open-note-button";
import { TaskPropertyBadges } from "@/components/task-property-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  formatDateValue,
  parseISODate,
  toISODate,
} from "@/components/ui/calendar-popover";
import { DateField } from "@/components/ui/date-time-field";
import { Input } from "@/components/ui/input";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import {
  TASK_STATUSES,
  effectiveRemindAt,
  isReservedPropertyTag,
  localDateTimeValue,
  readNoteProperties,
  visibleTags,
  type NotePropertyPatch,
  type Priority,
} from "@/lib/note-properties";
import {
  extractImageIds,
  getImageAlt,
  stripImageReferences,
} from "@/lib/images-shared";
import {
  UNORGANIZED_NOTEBOOK,
  countWords,
  formatExactDate,
  formatRelativeDate,
  type Note,
  type Notebook,
} from "@/lib/notes-shared";
import {
  MAX_TAGS_PER_NOTE,
  parseTagInput,
  tagKey,
} from "@/lib/tag-manager";
import { groupViewNotes } from "@/lib/view-filters";
import {
  BOARD_COLUMN_LABELS,
  type BoardColumnConfig,
  type BoardColumnId,
  type CardField,
  type ViewDensity,
  type ViewSort,
} from "@/lib/view-store";
import { cn } from "@/lib/utils";

import {
  NotePropertyInspector,
  PRIORITY_OPTIONS,
  STATUS_OPTIONS,
} from "@/components/task-form-popover";

type PropertyUpdate = (note: Note, patch: NotePropertyPatch) => void;
export type NoteFieldPatch = {
  notebookId?: string | null;
  tags?: string[];
};
type FieldUpdate = (note: Note, patch: NoteFieldPatch) => void;

type SharedViewProps = {
  notes: Note[];
  notebooks: Notebook[];
  preview?: NotePreviewLinkHandlers;
  actionsMenuId?: string;
};

type LayoutProps = {
  density: ViewDensity;
  cardFields: CardField[];
};

type SelectionProps = {
  selectedIds: string[];
  onToggleSelected: (id: string) => void;
};

type SortableViewProps = SharedViewProps & {
  sort: ViewSort;
  onSortChange: (sort: ViewSort) => void;
  onUpdateProperty: PropertyUpdate;
};

const COMPACT_CONTROL =
  "h-11 min-w-0 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8";

/* -------------------------------------------------------------------------- */
/* Phase C1 — Board                                                            */
/* -------------------------------------------------------------------------- */

type BoardCardProps = LayoutProps & {
  note: Note;
  selected: boolean;
  notebookName: string | null;
  preview?: NotePreviewLinkHandlers;
  actionsOpen: boolean;
  actionsMenuId?: string;
  dragging: boolean;
  canMovePrev: boolean;
  canMoveNext: boolean;
  onToggleSelected: (id: string) => void;
  onPatchStatus: (note: Note, column: BoardColumnId | "") => void;
  onUpdateProperty: PropertyUpdate;
  onMove: (note: Note, direction: -1 | 1) => void;
  onDragStart: (event: DragEvent<HTMLLIElement>, note: Note) => void;
  onDragEnd: () => void;
  onShowActions?: (note: Note, anchor: HTMLElement, autoFocus?: boolean) => void;
};

/** Compact task card. Controls stay in their own rows so the title never collapses. */
function BoardCard({
  note,
  selected,
  notebookName,
  preview,
  actionsOpen,
  actionsMenuId,
  density,
  cardFields,
  dragging,
  canMovePrev,
  canMoveNext,
  onToggleSelected,
  onPatchStatus,
  onUpdateProperty,
  onMove,
  onDragStart,
  onDragEnd,
  onShowActions,
}: BoardCardProps) {
  const title = note.title || "Untitled note";
  const imageIds = extractImageIds(note.content);
  const status = readNoteProperties(note.tags).status;
  const readableContent = imageIds
    .reduce((value, id) => stripImageReferences(value, id), note.content)
    .trim();
  const excerpt = readableContent.slice(0, 240);
  const dense = density === "dense";
  const showField = (field: CardField) => cardFields.includes(field);

  return (
    <li
      data-board-card=""
      data-board-card-id={note.id}
      data-density={density}
      data-dragging={dragging || undefined}
      draggable
      onDragStart={(event) => onDragStart(event, note)}
      onDragEnd={onDragEnd}
      className={cn(
        "min-w-0 rounded-xl border bg-card/80",
        dense ? "p-2" : "p-3",
        dragging && "opacity-60",
        selected && "ring-2 ring-surface-accent/50",
      )}
    >
      <div className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-2">
        <NoteBulkSelect
          title={title}
          checked={selected}
          onToggle={() => onToggleSelected(note.id)}
          className="-m-3"
        />
        <div className="flex min-w-0 items-start gap-2">
          {showField("images") ? (
            <NoteImageThumb
              imageIds={imageIds}
              title={title}
              alt={getImageAlt(note.content, imageIds[0])}
              className="size-8"
            />
          ) : null}
          <div data-board-card-title="" className="min-w-0 flex-1">
            <NoteTitleLink
              note={note}
              preview={preview}
              title={title}
              className="line-clamp-2 text-sm font-semibold leading-snug md:line-clamp-3"
            >
              {title}
            </NoteTitleLink>
          </div>
        </div>
        {note.pinned && (
          <Badge
            variant="secondary"
            title="Pinned"
            className="shrink-0 rounded-full px-2 py-0.5 text-[10px]"
          >
            <PinIcon className="size-3" aria-hidden />
            <span className="sr-only">Pinned</span>
          </Badge>
        )}
      </div>

      {showField("properties") ? (
        <TaskPropertyBadges
          tags={note.tags}
          max={3}
          nowrap
          omit={showField("due") ? undefined : ["due", "remind"]}
          className="mt-2"
        />
      ) : null}
      {showField("tags") ? (
        <NoteTagBadges
          tags={note.tags}
          max={2}
          nowrap
          className="mt-2"
          badgeClassName="max-w-[6rem]"
        />
      ) : null}

      {showField("excerpt") ? (
        <div data-board-card-excerpt="" className="mt-2 min-w-0">
          {excerpt ? (
            <MarkdownPreview
              content={excerpt}
              className={cn(
                "line-clamp-2 text-xs text-muted-foreground [&>ol]:line-clamp-2 [&>p]:line-clamp-2 [&>ul]:line-clamp-2",
                dense && "line-clamp-1 [&>p]:line-clamp-1",
              )}
            />
          ) : (
            <p className="line-clamp-2 text-xs italic text-muted-foreground">
              No content yet.
            </p>
          )}
        </div>
      ) : null}

      {showField("metadata") || showField("notebook") ? (
        <div
          data-board-card-meta=""
          className="mt-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden text-[11px] text-muted-foreground"
        >
          {showField("metadata") ? (
            <>
              <span className="shrink-0">{countWords(readableContent)} words</span>
              <span aria-hidden="true">·</span>
              <span suppressHydrationWarning className="truncate">
                Updated {formatRelativeDate(note.updatedAt)}
                <span className="sr-only">
                  {" "}
                  ({formatExactDate(note.updatedAt)})
                </span>
              </span>
            </>
          ) : null}
          {showField("notebook") && notebookName ? (
            <span className="truncate" title={notebookName}>
              · {notebookName}
            </span>
          ) : null}
        </div>
      ) : null}

      <Combobox
        label={`Status for ${title}`}
        options={STATUS_OPTIONS}
        value={status ?? ""}
        onValueChange={(value) => onPatchStatus(note, value as BoardColumnId | "")}
        clearable
        clearLabel="No status"
        className={cn(COMPACT_CONTROL, "mt-3 w-full")}
      />

      <div className="mt-3">
        <NotePropertyInspector
          noteId={note.id}
          title={title}
          tags={note.tags}
          kind={readNoteProperties(note.tags).kind === "reminder" ? "reminder" : "task"}
          onPatchProperty={(patch) => onUpdateProperty(note, patch)}
          variant="portal"
        />
      </div>

      <div
        data-board-card-footer=""
        className="mt-3 flex shrink-0 flex-wrap items-center gap-2 border-t pt-2"
      >
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Move ${title} to previous column`}
            disabled={!canMovePrev}
            onClick={() => onMove(note, -1)}
            className="size-11 md:size-8"
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Move ${title} to next column`}
            disabled={!canMoveNext}
            onClick={() => onMove(note, 1)}
            className="size-11 md:size-8"
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
        <OpenNoteButton
          noteId={note.id}
          aria-label={`Open note: ${title}`}
          showIcon={false}
          className="h-11 min-w-[8rem] flex-1 px-3 md:h-8 md:min-w-0"
        >
          <span data-board-open-label="">Open note</span>
        </OpenNoteButton>
        <NoteActionsTrigger
          title={title}
          noteId={note.id}
          open={actionsOpen}
          menuId={actionsMenuId}
          onToggle={(anchor) => onShowActions?.(note, anchor, true)}
        />
      </div>
    </li>
  );
}

export function BoardView({
  notes,
  notebooks,
  preview,
  selectedIds,
  onToggleSelected,
  onUpdateProperty,
  onShowActions,
  actionsOpenId,
  actionsMenuId,
  density,
  cardFields,
  boardColumns,
}: SharedViewProps &
  SelectionProps &
  LayoutProps & {
    onUpdateProperty: PropertyUpdate;
    boardColumns: BoardColumnConfig;
    onShowActions?: (
      note: Note,
      anchor: HTMLElement,
      autoFocus?: boolean,
    ) => void;
    actionsOpenId?: string | null;
  }) {
  const groups = useMemo(
    () => groupViewNotes(notes, "status", notebooks),
    [notes, notebooks],
  );
  const notebooksById = useMemo(
    () => new Map(notebooks.map((notebook) => [notebook.id, notebook])),
    [notebooks],
  );
  const headingId = useId();
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<BoardColumnId | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const columns = useMemo(() => {
    const byId = new Map(groups.map((group) => [group.id, group.notes]));
    const configured = boardColumns.columns.map((id) => ({
      id,
      label: BOARD_COLUMN_LABELS[id],
      notes: byId.get(id) ?? [],
    }));
    return boardColumns.collapseEmpty
      ? configured.filter((column) => column.notes.length > 0)
      : configured;
  }, [boardColumns, groups]);
  const dense = density === "dense";

  function patchStatus(note: Note, column: BoardColumnId | "") {
    const value =
      column === "" || column === "no-status"
        ? null
        : (column as (typeof TASK_STATUSES)[number]);
    const properties = readNoteProperties(note.tags);
    onUpdateProperty(note, {
      status: value,
      completedAt:
        value === "done"
          ? (properties.completedAt ?? localDateTimeValue())
          : null,
    });
  }

  function move(note: Note, direction: -1 | 1) {
    const current: BoardColumnId =
      readNoteProperties(note.tags).status ?? "no-status";
    const index = columns.findIndex((column) => column.id === current);
    if (index < 0) return;
    const target = Math.min(columns.length - 1, Math.max(0, index + direction));
    if (target === index) return;
    patchStatus(note, columns[target].id);
  }

  function handleDragStart(event: DragEvent<HTMLLIElement>, note: Note) {
    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        "button, a, input, select, textarea, label, [data-note-bulk-select], [role='combobox']",
      )
    ) {
      event.preventDefault();
      return;
    }
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", note.id);
    setDraggedNoteId(note.id);
  }

  function handleDrop(event: DragEvent<HTMLElement>, column: BoardColumnId) {
    event.preventDefault();
    const noteId = event.dataTransfer.getData("text/plain") || draggedNoteId;
    setDraggedNoteId(null);
    setDropTarget(null);
    const note = notes.find((item) => item.id === noteId);
    if (!note) return;
    patchStatus(note, column);
    setAnnouncement(
      `${note.title || "Untitled note"} moved to ${BOARD_COLUMN_LABELS[column]}.`,
    );
  }

  return (
    <div
      data-view-board=""
      data-density={density}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {columns.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No board columns are enabled. Enable one in the Views menu.
        </p>
      ) : (
        columns.map((column) => {
          const titleId = `${headingId}-${column.id}`;
          const columnIndex = columns.findIndex((item) => item.id === column.id);
          return (
            <section
              key={column.id}
              role="group"
              aria-labelledby={titleId}
              data-board-column={column.id}
              data-drop-target={dropTarget === column.id || undefined}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDropTarget(column.id);
              }}
              onDragLeave={(event) => {
                if (
                  !event.currentTarget.contains(
                    event.relatedTarget as Node | null,
                  )
                ) {
                  setDropTarget(null);
                }
              }}
              onDrop={(event) => handleDrop(event, column.id)}
              className={cn(
                "min-w-0 rounded-2xl border bg-card/40",
                dense ? "p-2" : "p-3",
                dropTarget === column.id && "border-surface-accent bg-surface-accent/5",
              )}
            >
              <div className={cn("flex items-center gap-2", dense ? "mb-2" : "mb-3")}>
                <h2 id={titleId} className="text-sm font-semibold">
                  {column.label}
                </h2>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  {column.notes.length}
                </span>
              </div>
              {column.notes.length === 0 ? (
                <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                  No tasks here
                </p>
              ) : (
                <ul className={cn("grid", dense ? "gap-1.5" : "gap-2")}>
                  {column.notes.map((note) => (
                    <BoardCard
                      key={note.id}
                      note={note}
                      selected={selectedIds.includes(note.id)}
                      notebookName={
                        note.notebookId
                          ? notebooksById.get(note.notebookId)?.name ?? null
                          : null
                      }
                      preview={preview}
                      actionsOpen={actionsOpenId === note.id}
                      actionsMenuId={actionsMenuId}
                      density={density}
                      cardFields={cardFields}
                      dragging={draggedNoteId === note.id}
                      canMovePrev={columnIndex > 0}
                      canMoveNext={columnIndex < columns.length - 1}
                      onToggleSelected={onToggleSelected}
                      onPatchStatus={patchStatus}
                      onUpdateProperty={onUpdateProperty}
                      onMove={move}
                      onDragStart={handleDragStart}
                      onDragEnd={() => {
                        setDraggedNoteId(null);
                        setDropTarget(null);
                      }}
                      onShowActions={onShowActions}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Phase C2 — Table                                                            */
/* -------------------------------------------------------------------------- */

const TABLE_COLUMNS: ReadonlyArray<{
  key: string;
  label: string;
  sort: ViewSort;
}> = [
  { key: "title", label: "Title", sort: "title" },
  { key: "status", label: "Status", sort: "status" },
  { key: "priority", label: "Priority", sort: "priority" },
  { key: "due", label: "Due", sort: "due" },
  { key: "notebook", label: "Notebook", sort: "notebook" },
  { key: "tags", label: "Tags", sort: "tags" },
];

function InlineTagsCell({
  note,
  onCommit,
}: {
  note: Note;
  onCommit: (note: Note, tags: string[]) => void;
}) {
  const title = note.title || "Untitled note";
  const displayTags = visibleTags(note.tags);
  const shownTags = displayTags.slice(0, 3).map((tag) => `#${tag}`);
  const hiddenTags = displayTags.slice(3).map((tag) => `#${tag}`);
  const visibleLabel = shownTags.length
    ? `${shownTags.join(" ")}${hiddenTags.length ? ` +${hiddenTags.length} more tags: ${hiddenTags.join(" ")}` : ""}`
    : "—";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => displayTags.join(", "));

  function commit() {
    if (!editing) return;
    setEditing(false);

    const reserved = note.tags.filter(isReservedPropertyTag);
    const seen = new Set(reserved.map(tagKey));
    const next = [...reserved];
    for (const tag of parseTagInput(draft)) {
      if (isReservedPropertyTag(tag)) continue;
      const key = tagKey(tag);
      if (seen.has(key)) continue;
      if (next.length >= MAX_TAGS_PER_NOTE) break;
      seen.add(key);
      next.push(tag);
    }

    const unchanged =
      next.length === note.tags.length &&
      next.every((tag, index) => tag === note.tags[index]);
    setDraft(visibleTags(next).join(", "));
    if (!unchanged) onCommit(note, next);
  }

  if (editing) {
    return (
      <Input
        aria-label={`Tags for ${title}`}
        value={draft}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setDraft(visibleTags(note.tags).join(", "));
            setEditing(false);
          }
        }}
        className={cn(COMPACT_CONTROL, "min-w-[10rem]")}
      />
    );
  }

  return (
    <button
      type="button"
      aria-label={`Edit tags for ${title}. ${visibleLabel}`}
      onClick={() => {
        setDraft(displayTags.join(", "));
        setEditing(true);
      }}
      className={cn(
        "flex min-h-11 min-w-[8rem] max-w-[240px] items-center rounded-md px-1 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0",
      )}
    >
      {visibleTags(note.tags).length === 0 ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <NoteTagBadges
          tags={note.tags}
          max={3}
          className="gap-1"
          badgeClassName="text-[10px]"
        />
      )}
    </button>
  );
}

export function TableView({
  notes,
  notebooks,
  preview,
  selectedIds,
  onToggleSelected,
  sort,
  onSortChange,
  onUpdateProperty,
  onUpdateFields,
  onShowActions,
  actionsOpenId,
  actionsMenuId,
  density,
  cardFields,
}: SortableViewProps &
  SelectionProps &
  LayoutProps & {
    onUpdateFields: FieldUpdate;
    onShowActions?: (
      note: Note,
      anchor: HTMLElement,
      autoFocus?: boolean,
    ) => void;
    actionsOpenId?: string | null;
  }) {
  const captionId = useId();
  const dense = density === "dense";
  const cellClass = dense ? "px-2 py-1" : "px-3 py-2";
  const notebookOptions = useMemo(
    () => [
      { value: UNORGANIZED_NOTEBOOK, label: "Unorganized" },
      ...notebooks.map((notebook) => ({
        value: notebook.id,
        label: notebook.name,
      })),
    ],
    [notebooks],
  );

  function patchDue(note: Note, value: string) {
    const currentTime = readNoteProperties(note.tags).due?.value.split("T")[1];
    onUpdateProperty(note, {
      due: value ? (currentTime ? `${value}T${currentTime}` : value) : null,
    });
  }

  function patchStatus(note: Note, value: string) {
    const status =
      value && (TASK_STATUSES as readonly string[]).includes(value)
        ? (value as (typeof TASK_STATUSES)[number])
        : null;
    const properties = readNoteProperties(note.tags);
    onUpdateProperty(note, {
      status,
      completedAt:
        status === "done"
          ? (properties.completedAt ?? localDateTimeValue())
          : null,
    });
  }

  // Paint containment keeps the wide table from expanding Chrome's mobile
  // layout viewport; the wrapper itself still scrolls horizontally.
  return (
    <ScrollSlider
      as="div"
      orientation="horizontal"
      data-view-table=""
      data-density={density}
      className="w-full overflow-x-auto rounded-2xl border bg-card/50 [contain:paint]"
    >
      <table className="w-full min-w-[720px] border-collapse text-left text-xs">
        <caption id={captionId} className="sr-only">
          Notes table. Use the column buttons to change the active sort.
        </caption>
        <thead>
          <tr className="border-b bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
            <th scope="col" aria-label="Select notes" className={cellClass}>
              <span className="sr-only">Select</span>
            </th>
            {TABLE_COLUMNS.map((column) => (
              <th
                key={column.key}
                scope="col"
                aria-sort={sort === column.sort ? "ascending" : "none"}
                className={cn("whitespace-nowrap font-medium", cellClass)}
              >
                <button
                  type="button"
                  aria-label={`Sort by ${column.label}`}
                  aria-pressed={sort === column.sort}
                  onClick={() => onSortChange(column.sort)}
                  className="min-h-11 rounded-sm px-1 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-0"
                >
                  {column.label}
                  {sort === column.sort ? " ↑" : ""}
                </button>
              </th>
            ))}
            <th scope="col" aria-label="Actions" className={cellClass}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => {
            const title = note.title || "Untitled note";
            const properties = readNoteProperties(note.tags);
            return (
              <tr
                key={note.id}
                data-table-row=""
                data-density={density}
                className="border-b last:border-0 hover:bg-muted/20"
              >
                <td className={cellClass}>
                  <NoteBulkSelect
                    title={title}
                    checked={selectedIds.includes(note.id)}
                    onToggle={() => onToggleSelected(note.id)}
                    className="-my-2 -ml-3"
                  />
                </td>
                <td className={cn("max-w-[240px]", cellClass)}>
                  <span className="flex items-center gap-2">
                    {cardFields.includes("images") ? (
                      <NoteImageThumb
                        imageIds={extractImageIds(note.content)}
                        title={title}
                        alt={getImageAlt(note.content, extractImageIds(note.content)[0])}
                        className="size-8"
                      />
                    ) : null}
                    <NoteTitleLink
                      note={note}
                      preview={preview}
                      className="block min-w-0 truncate font-medium"
                    >
                      {title}
                    </NoteTitleLink>
                  </span>
                </td>
                <td className={cellClass}>
                  <Combobox
                    label={`Status for ${title}`}
                    options={STATUS_OPTIONS}
                    value={properties.status ?? ""}
                    onValueChange={(value) => patchStatus(note, value)}
                    className={COMPACT_CONTROL}
                  />
                </td>
                <td className={cellClass}>
                  <Combobox
                    label={`Priority for ${title}`}
                    options={PRIORITY_OPTIONS}
                    value={properties.priority ?? ""}
                    onValueChange={(value) =>
                      onUpdateProperty(note, {
                        priority: (value || null) as Priority | null,
                      })
                    }
                    className={COMPACT_CONTROL}
                  />
                </td>
                <td className={cellClass}>
                  <DateField
                    label={`Due date for ${title}`}
                    aria-label={`Due date for ${title}`}
                    value={properties.due?.value.slice(0, 10) ?? ""}
                    onChange={(value) => patchDue(note, value)}
                    className={cn(COMPACT_CONTROL, "w-36")}
                  />
                </td>
                <td className={cn("whitespace-nowrap", cellClass)}>
                  <Combobox
                    label={`Notebook for ${title}`}
                    options={notebookOptions}
                    value={note.notebookId ?? UNORGANIZED_NOTEBOOK}
                    onValueChange={(value) =>
                      onUpdateFields(note, {
                        notebookId:
                          value === UNORGANIZED_NOTEBOOK ? null : value,
                      })
                    }
                    className={cn(COMPACT_CONTROL, "w-36")}
                  />
                </td>
                <td className={cn("max-w-[240px]", cellClass)}>
                  <InlineTagsCell
                    note={note}
                    onCommit={(target, tags) => onUpdateFields(target, { tags })}
                  />
                </td>
                <td className={cellClass}>
                  <NoteActionsTrigger
                    title={title}
                    noteId={note.id}
                    open={actionsOpenId === note.id}
                    menuId={actionsMenuId}
                    onToggle={(anchor) => onShowActions?.(note, anchor, true)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </ScrollSlider>
  );
}

/* -------------------------------------------------------------------------- */
/* Phase C3 — Calendar                                                         */
/* -------------------------------------------------------------------------- */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = [
  { short: "Su", long: "Sunday" },
  { short: "Mo", long: "Monday" },
  { short: "Tu", long: "Tuesday" },
  { short: "We", long: "Wednesday" },
  { short: "Th", long: "Thursday" },
  { short: "Fr", long: "Friday" },
  { short: "Sa", long: "Saturday" },
];

const DAY_LABEL = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});

function buildMonthCells(viewDate: Date) {
  const first = new Date(viewDate.getFullYear(), viewDate.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  );
}

export function CalendarView({
  notes,
  preview,
  selectedIds,
  onToggleSelected,
  onUpdateProperty,
  onShowActions,
  actionsOpenId,
  actionsMenuId,
}: SharedViewProps &
  SelectionProps & {
    onUpdateProperty: PropertyUpdate;
    onShowActions?: (
      note: Note,
      anchor: HTMLElement,
      autoFocus?: boolean,
    ) => void;
    actionsOpenId?: string | null;
  }) {
  const now = new Date();
  const todayKey = toISODate(now);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [draggedNoteId, setDraggedNoteId] = useState<string | null>(null);
  const [dropDate, setDropDate] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const pendingFocusRef = useRef<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const detailsHeadingId = useId();

  const notesByDay = useMemo(() => {
    const byDay = new Map<string, Note[]>();
    for (const note of notes) {
      const properties = readNoteProperties(note.tags);
      const dateValue =
        properties.kind === "reminder"
          ? effectiveRemindAt(properties)
          : (properties.due?.value ?? null);
      if (!dateValue) continue;
      const day = dateValue.slice(0, 10);
      if (!parseISODate(day)) continue;
      const existing = byDay.get(day) ?? [];
      existing.push(note);
      byDay.set(day, existing);
    }
    return byDay;
  }, [notes]);

  const cells = useMemo(() => buildMonthCells(viewMonth), [viewMonth]);
  const selectedNotes = notesByDay.get(selectedDate) ?? [];

  useEffect(() => {
    const key = pendingFocusRef.current;
    if (!key) return;
    gridRef.current
      ?.querySelector<HTMLButtonElement>(
        `[data-calendar-view-day][data-date="${key}"]`,
      )
      ?.focus({ preventScroll: true });
    pendingFocusRef.current = null;
  }, [viewMonth]);

  const focusDay = useCallback((date: Date) => {
    const key = toISODate(date);
    const sameMonth =
      date.getFullYear() === viewMonth.getFullYear() &&
      date.getMonth() === viewMonth.getMonth();
    if (!sameMonth) {
      pendingFocusRef.current = key;
      setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    } else {
      gridRef.current
        ?.querySelector<HTMLButtonElement>(
          `[data-calendar-view-day][data-date="${key}"]`,
        )
        ?.focus({ preventScroll: true });
    }
  }, [viewMonth]);

  const selectDay = useCallback(
    (date: Date) => {
      preview?.onClose();
      const key = toISODate(date);
      setSelectedDate(key);
      focusDay(date);
    },
    [focusDay, preview],
  );

  function changeMonth(offset: number) {
    preview?.onClose();
    const next = new Date(
      viewMonth.getFullYear(),
      viewMonth.getMonth() + offset,
      1,
    );
    setViewMonth(next);
    setSelectedDate(toISODate(next));
  }

  function patchDate(note: Note, value: string) {
    const properties = readNoteProperties(note.tags);
    if (properties.kind === "reminder") {
      // Calendar grouping uses the effective reminder time, so a moved
      // reminder must be stored at the displayed time with its snooze cleared.
      const currentTime = (
        effectiveRemindAt(properties) ??
        properties.remindAt ??
        ""
      ).split("T")[1];
      onUpdateProperty(note, {
        remindAt: value
          ? currentTime
            ? `${value}T${currentTime}`
            : value
          : null,
        snooze: null,
      });
      return;
    }

    const currentTime = properties.due?.value.split("T")[1];
    onUpdateProperty(note, {
      due: value ? (currentTime ? `${value}T${currentTime}` : value) : null,
    });
  }

  function handleChipDragStart(event: DragEvent<HTMLSpanElement>, note: Note) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", note.id);
    setDraggedNoteId(note.id);
  }

  function handleDayDrop(event: DragEvent<HTMLButtonElement>, date: string) {
    event.preventDefault();
    const noteId = event.dataTransfer.getData("text/plain") || draggedNoteId;
    setDraggedNoteId(null);
    setDropDate(null);
    const note = notes.find((item) => item.id === noteId);
    if (!note) return;
    patchDate(note, date);
    setAnnouncement(
      `${note.title || "Untitled note"} moved to ${formatDateValue(date)}.`,
    );
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    let target: Date | null = null;
    switch (event.key) {
      case "ArrowLeft":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
        break;
      case "ArrowRight":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
        break;
      case "ArrowUp":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7);
        break;
      case "ArrowDown":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7);
        break;
      case "Home":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() - date.getDay());
        break;
      case "End":
        target = new Date(date.getFullYear(), date.getMonth(), date.getDate() + (6 - date.getDay()));
        break;
      case "PageUp":
        target = new Date(date.getFullYear(), date.getMonth() - 1, date.getDate());
        break;
      case "PageDown":
        target = new Date(date.getFullYear(), date.getMonth() + 1, date.getDate());
        break;
      default:
        return;
    }
    event.preventDefault();
    selectDay(target);
  }

  const focusableKey = cells.some((cell) => toISODate(cell) === selectedDate)
    ? selectedDate
    : cells.some((cell) => toISODate(cell) === todayKey)
      ? todayKey
      : toISODate(cells[0] ?? now);

  return (
    <div data-view-calendar="" className="grid gap-4">
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Previous month"
            onClick={() => changeMonth(-1)}
            className="size-11 md:size-9"
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <h2 id={headingId} aria-live="polite" className="min-w-40 text-center text-sm font-semibold">
            {MONTHS[viewMonth.getMonth()]} {viewMonth.getFullYear()}
          </h2>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Next month"
            onClick={() => changeMonth(1)}
            className="size-11 md:size-9"
          >
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 md:min-h-0"
          onClick={() => {
            preview?.onClose();
            const target = new Date(now.getFullYear(), now.getMonth(), 1);
            setViewMonth(target);
            setSelectedDate(todayKey);
            focusDay(now);
          }}
        >
          Today
        </Button>
      </div>

      <div
        ref={gridRef}
        role="grid"
        aria-label="Due date calendar"
        aria-labelledby={headingId}
        className="overflow-hidden rounded-2xl border bg-card/50"
      >
        <div role="row" className="grid grid-cols-7 border-b bg-muted/40">
          {WEEKDAYS.map((day) => (
            <span
              key={day.long}
              role="columnheader"
              aria-label={day.long}
              className="px-1 py-2 text-center text-[11px] font-medium text-muted-foreground"
            >
              {day.short}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, weekIndex) => (
          <div
            key={weekIndex}
            role="row"
            className="grid grid-cols-7 border-b last:border-0"
          >
            {cells.slice(weekIndex * 7, weekIndex * 7 + 7).map((date) => {
              const key = toISODate(date);
              const dueNotes = notesByDay.get(key) ?? [];
              const isCurrentMonth = date.getMonth() === viewMonth.getMonth();
              // axe's label-content-name-mismatch requires the rendered text to
              // appear in the accessible name in the same order. Keep the full
              // date after that text so screen readers still hear it. The
              // explicit spaces in the spans below keep the day number and
              // titles as separate tokens in axe's visible-text comparison.
              const visibleDayLabel = [
                String(date.getDate()),
                ...dueNotes
                  .slice(0, 2)
                  .map((note) => note.title || "Untitled note"),
                dueNotes.length > 2 ? `+${dueNotes.length - 2} more` : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div
                  key={key}
                  role="gridcell"
                  className={cn(
                    "min-w-0 border-r p-0.5 last:border-r-0",
                    !isCurrentMonth && "bg-muted/20",
                  )}
                >
                  <button
                    type="button"
                    data-calendar-view-day=""
                    data-date={key}
                    data-selected={selectedDate === key}
                    data-today={todayKey === key}
                    data-due-count={dueNotes.length}
                    data-drop-date={dropDate === key || undefined}
                    tabIndex={focusableKey === key ? 0 : -1}
                    aria-label={`${visibleDayLabel}, ${DAY_LABEL.format(date)}`}
                    aria-pressed={selectedDate === key}
                    onClick={() => selectDay(date)}
                    onKeyDown={(event) => handleKeyDown(event, date)}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      setDropDate(key);
                    }}
                    onDragLeave={(event) => {
                      if (
                        !event.currentTarget.contains(
                          event.relatedTarget as Node | null,
                        )
                      ) {
                        setDropDate(null);
                      }
                    }}
                    onDrop={(event) => handleDayDrop(event, key)}
                    className={cn(
                      "flex min-h-11 w-full min-w-0 flex-col items-center gap-0.5 rounded-md px-0.5 py-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selectedDate === key || isCurrentMonth
                        ? todayKey === key && selectedDate !== key
                          ? "font-semibold text-surface-accent"
                          : "text-foreground"
                        : "text-muted-foreground",
                      todayKey === key && "font-semibold",
                      selectedDate === key && "bg-surface-accent/15",
                      dropDate === key && "ring-2 ring-surface-accent",
                    )}
                  >
                    <span className="text-xs leading-none">
                      {date.getDate()}
                      {" "}
                    </span>
                    {dueNotes.length > 0 ? (
                      <span className="flex min-[420px]:hidden gap-0.5" aria-hidden>
                        {dueNotes.slice(0, 3).map((note) => (
                          <span
                            key={note.id}
                            className="size-1 rounded-full bg-surface-accent"
                          />
                        ))}
                      </span>
                    ) : null}
                    <span className="hidden w-full min-w-0 min-[420px]:grid gap-0.5">
                      {dueNotes.slice(0, 2).map((note) => (
                        <span
                          key={note.id}
                          data-calendar-note-chip=""
                          data-note-id={note.id}
                          data-dragging={draggedNoteId === note.id || undefined}
                          draggable
                          onDragStart={(event) => handleChipDragStart(event, note)}
                          onDragEnd={() => {
                            setDraggedNoteId(null);
                            setDropDate(null);
                          }}
                          className={cn(
                            "block truncate rounded bg-surface-accent/15 px-1 text-[9px] leading-tight text-foreground",
                            draggedNoteId === note.id && "opacity-60",
                          )}
                          onPointerEnter={(event) => {
                            if (event.pointerType === "mouse") {
                              preview?.onHover(note, event.currentTarget);
                            }
                          }}
                          onPointerLeave={(event) => {
                            if (event.pointerType === "mouse") {
                              preview?.onClose();
                            }
                          }}
                        >
                          {note.title || "Untitled note"}
                          {" "}
                        </span>
                      ))}
                      {dueNotes.length > 2 ? (
                        <span className="text-[9px] leading-tight text-foreground">
                          +{dueNotes.length - 2} more
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <section
        data-calendar-details=""
        role="group"
        aria-labelledby={detailsHeadingId}
        className="rounded-2xl border bg-card/60 p-4"
      >
        <p className="sr-only" role="status" aria-live="polite">
          {`Due ${formatDateValue(selectedDate)}. ${selectedNotes.length} ${selectedNotes.length === 1 ? "note" : "notes"}.`}
        </p>
        <div className="mb-3 flex items-center gap-2">
          <CalendarDaysIcon className="size-4 text-surface-accent" aria-hidden />
          <h3 id={detailsHeadingId} className="text-sm font-semibold">
            Due {formatDateValue(selectedDate)}
          </h3>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {selectedNotes.length}
          </span>
        </div>
        {selectedNotes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No notes are due on this day.
          </p>
        ) : (
          <ul className="grid gap-2">
            {selectedNotes.map((note) => {
              const properties = readNoteProperties(note.tags);
              const dateValue =
                properties.kind === "reminder"
                  ? effectiveRemindAt(properties)
                  : (properties.due?.value ?? "");
              const time = dateValue?.split("T")[1];
              const title = note.title || "Untitled note";
              return (
                <li
                  key={note.id}
                  data-calendar-details-note={note.id}
                  className="grid min-w-0 gap-2 rounded-lg border bg-background/60 px-3 py-2 sm:flex sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <NoteBulkSelect
                      title={title}
                      checked={selectedIds.includes(note.id)}
                      onToggle={() => onToggleSelected(note.id)}
                      className="-m-3"
                    />
                    <NoteImageThumb
                      imageIds={extractImageIds(note.content)}
                      title={title}
                      alt={getImageAlt(note.content, extractImageIds(note.content)[0])}
                      className="size-9"
                    />
                    <NoteTitleLink
                      note={note}
                      preview={preview}
                      className="min-w-0 flex-1 truncate text-sm font-medium"
                    >
                      {title}
                    </NoteTitleLink>
                    {time ? (
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        {time}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto">
                    <DateField
                      label={`Calendar date for ${title}`}
                      aria-label={`Calendar date for ${title}`}
                      value={dateValue?.slice(0, 10) ?? ""}
                      onChange={(value) => patchDate(note, value ?? "")}
                      className={cn(COMPACT_CONTROL, "w-36")}
                    />
                    <TaskPropertyBadges tags={note.tags} max={2} nowrap />
                    <NoteTagBadges
                      tags={note.tags}
                      max={2}
                      nowrap
                      badgeClassName="max-w-[6rem]"
                    />
                    <NoteActionsTrigger
                      title={title}
                      noteId={note.id}
                      open={actionsOpenId === note.id}
                      menuId={actionsMenuId}
                      onToggle={(anchor) =>
                        onShowActions?.(note, anchor, true)
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
