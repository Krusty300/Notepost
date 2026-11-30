"use client";

import {
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CalendarClockIcon,
  CheckIcon,
  CopyIcon,
  EllipsisIcon,
  PencilIcon,
  PinIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";

import { AnchoredMenu } from "@/components/ui/anchored-menu";
import {
  PRIORITY_OPTIONS,
  SNOOZE_OPTIONS,
  STATUS_OPTIONS,
} from "@/components/task-form-popover";
import {
  advanceRecurrence,
  formatTemporalLabel,
  isNoteComplete,
  localDateString,
  localDateTimeValue,
  readNoteProperties,
  resolveNoteKind,
  snoozeLabel,
  visibleTags,
  type NoteKind,
  type NotePropertyPatch,
  type Priority,
  type SnoozeDuration,
  type TaskStatus,
} from "@/lib/note-properties";
import { snoozePropertyPatch } from "@/lib/reminder-scheduling";
import type { Note, Notebook } from "@/lib/notes-shared";
import { cn } from "@/lib/utils";

const MENU_WIDTH = 240;
const MENU_MAX_HEIGHT = 420;

type Submenu =
  | "none"
  | "notebook"
  | "tag"
  | "status"
  | "priority"
  | "due"
  | "snooze"
  | "reschedule"
  | "convert";

type MenuItemProps = {
  label: string;
  icon: ReactNode;
  onSelect?: () => void;
  href?: string;
  role?: "menuitem" | "menuitemcheckbox";
  checked?: boolean;
  disabled?: boolean;
  pending?: boolean;
  danger?: boolean;
  hint?: string;
};

function MenuItem({
  label,
  icon,
  onSelect,
  href,
  role = "menuitem",
  checked,
  disabled,
  pending,
  danger,
  hint,
}: MenuItemProps) {
  const className = cn(
    "flex min-h-9 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs outline-none transition-colors focus-visible:bg-accent focus-visible:text-accent-foreground md:min-h-8",
    danger
      ? "text-destructive/90 hover:bg-destructive/10 hover:text-destructive"
      : "hover:bg-muted/70",
    disabled && "pointer-events-none opacity-50",
  );
  const content = (
    <>
      <span className="shrink-0 text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">
          {pending ? "Saving…" : label}
        </span>
        {hint ? (
          <span className="block truncate text-[10px] text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        role="menuitem"
        tabIndex={-1}
        aria-disabled={disabled || undefined}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          onSelect?.();
        }}
        className={className}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      role={role}
      tabIndex={-1}
      aria-checked={role === "menuitemcheckbox" ? checked : undefined}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={onSelect}
      className={className}
    >
      {content}
    </button>
  );
}

function MenuGroup({
  label,
  children,
  bordered,
}: {
  label: string;
  children: ReactNode;
  bordered?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("px-1 pb-1", bordered && "border-t border-border pt-1")}
    >
      <p
        aria-hidden
        className="px-2 pb-0.5 pt-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground"
      >
        {label}
      </p>
      {children}
    </div>
  );
}

function dateAfter(days: number, hour?: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  if (hour !== undefined) date.setHours(hour, 0, 0, 0);
  return hour === undefined ? localDateString(date) : localDateTimeValue(date);
}

type NoteCardActionsProps = {
  note: Note;
  anchor: HTMLElement | null;
  menuId: string;
  notebooks: Notebook[];
  availableTags: string[];
  pendingAction: string | null;
  onClose: () => void;
  onReturnFocus: () => void;
  onEdit: (note: Note) => void;
  onTogglePin: (note: Note) => void | Promise<void>;
  onDelete: (note: Note) => void;
  onDuplicate: (note: Note) => void | Promise<void>;
  onConvertKind: (note: Note, kind: Exclude<NoteKind, "note">) => void | Promise<void>;
  onPatchProperty: (
    note: Note,
    patch: NotePropertyPatch,
    message?: string,
  ) => void | Promise<void>;
  onUpdateFields: (
    note: Note,
    patch: { notebookId?: string | null; tags?: string[] },
  ) => void | Promise<void>;
  onAddTag: (note: Note, tag: string) => void | Promise<void>;
  onDismissReminder: (note: Note) => void | Promise<void>;
  autoFocus?: boolean;
};

/** Shared compact action menu used by the grid and every workspace view. */
export function NoteCardActions({
  note,
  anchor,
  menuId,
  notebooks,
  availableTags,
  pendingAction,
  onClose,
  onReturnFocus,
  onEdit,
  onTogglePin,
  onDelete,
  onDuplicate,
  onConvertKind,
  onPatchProperty,
  onUpdateFields,
  onAddTag,
  onDismissReminder,
  autoFocus = false,
}: NoteCardActionsProps) {
  const [submenu, setSubmenu] = useState<Submenu>("none");
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);
  const title = note.title || "Untitled note";
  const properties = readNoteProperties(note.tags);
  const kind = resolveNoteKind(note.tags);
  const busy = Boolean(pendingAction);
  const currentTags = visibleTags(note.tags);

  const closeAndReturnFocus = useCallback(() => {
    onClose();
    onReturnFocus();
  }, [onClose, onReturnFocus]);

  const choose = useCallback(
    (callback: () => void | Promise<void>) => {
      closeAndReturnFocus();
      void callback();
    },
    [closeAndReturnFocus],
  );

  const state = useCallback(
    (key: string) => ({
      pending: pendingAction === key,
      disabled: busy && pendingAction !== key,
    }),
    [busy, pendingAction],
  );

  const backItem = (
    <MenuItem
      label="Back to actions"
      icon={<ArrowLeftIcon className="size-3.5" />}
      onSelect={() => setSubmenu("none")}
    />
  );

  let content: ReactNode;

  if (submenu === "notebook") {
    content = (
      <MenuGroup label="Move to notebook">
        {backItem}
        <MenuItem
          label="Unorganized"
          icon={<BookOpenIcon className="size-3.5" />}
          onSelect={() =>
            choose(() => onUpdateFields(note, { notebookId: null }))
          }
        />
        {notebooks.map((notebook) => (
          <MenuItem
            key={notebook.id}
            label={notebook.name}
            icon={<BookOpenIcon className="size-3.5" />}
            onSelect={() =>
              choose(() =>
                onUpdateFields(note, { notebookId: notebook.id }),
              )
            }
          />
        ))}
      </MenuGroup>
    );
  } else if (submenu === "tag") {
    const options = availableTags.filter((tag) => !currentTags.includes(tag));
    content = (
      <MenuGroup label="Add tag">
        {backItem}
        {options.length === 0 ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            Every available tag is already on this note.
          </p>
        ) : (
          options.map((tag) => (
            <MenuItem
              key={tag}
              label={`#${tag}`}
              icon={<TagIcon className="size-3.5" />}
              onSelect={() => choose(() => onAddTag(note, tag))}
            />
          ))
        )}
      </MenuGroup>
    );
  } else if (submenu === "status") {
    content = (
      <MenuGroup label="Change status">
        {backItem}
        {STATUS_OPTIONS.map((option) => (
          <MenuItem
            key={option.value}
            label={option.label}
            icon={<CheckIcon className="size-3.5" />}
            onSelect={() =>
              choose(() =>
                onPatchProperty(note, {
                  status: (option.value || null) as TaskStatus | null,
                  completedAt:
                    option.value === "done"
                      ? (properties.completedAt ?? localDateTimeValue())
                      : null,
                }),
              )
            }
          />
        ))}
      </MenuGroup>
    );
  } else if (submenu === "priority") {
    content = (
      <MenuGroup label="Change priority">
        {backItem}
        {PRIORITY_OPTIONS.map((option) => (
          <MenuItem
            key={option.value}
            label={option.label}
            icon={<CheckIcon className="size-3.5" />}
            onSelect={() =>
              choose(() =>
                onPatchProperty(note, {
                  priority: (option.value || null) as Priority | null,
                }),
              )
            }
          />
        ))}
      </MenuGroup>
    );
  } else if (submenu === "due" || submenu === "reschedule") {
    const isDue = submenu === "due";
    const options = [
      { label: "Today", value: dateAfter(0, isDue ? undefined : 9) },
      { label: "Tomorrow", value: dateAfter(1, isDue ? undefined : 9) },
      { label: "Next week", value: dateAfter(7, isDue ? undefined : 9) },
    ];
    content = (
      <MenuGroup label={isDue ? "Set due date" : "Reschedule reminder"}>
        {backItem}
        {options.map((option) => (
          <MenuItem
            key={option.label}
            label={option.label}
            icon={<CalendarClockIcon className="size-3.5" />}
            onSelect={() =>
              choose(() =>
                onPatchProperty(
                  note,
                  isDue
                    ? { due: option.value }
                    : { remindAt: option.value, snooze: null },
                ),
              )
            }
          />
        ))}
        <MenuItem
          label={isDue ? "Clear due date" : "Clear reminder time"}
          icon={<EllipsisIcon className="size-3.5" />}
          onSelect={() =>
            choose(() =>
              onPatchProperty(
                note,
                isDue ? { due: null } : { remindAt: null, snooze: null },
              ),
            )
          }
        />
      </MenuGroup>
    );
  } else if (submenu === "snooze") {
    content = (
      <MenuGroup label="Snooze reminder">
        {backItem}
        {SNOOZE_OPTIONS.filter((option) => option.value).map((option) => (
          <MenuItem
            key={option.value}
            label={option.label}
            icon={<CalendarClockIcon className="size-3.5" />}
            onSelect={() =>
              choose(() =>
                onPatchProperty(
                  note,
                  snoozePropertyPatch(
                    note.tags,
                    option.value as SnoozeDuration,
                  ),
                  `Snoozed for ${snoozeLabel(option.value as SnoozeDuration)}.`,
                ),
              )
            }
          />
        ))}
      </MenuGroup>
    );
  } else if (submenu === "convert") {
    content = (
      <MenuGroup label="Convert to">
        {backItem}
        <MenuItem
          label="Task"
          icon={<CheckIcon className="size-3.5" />}
          onSelect={() => choose(() => onConvertKind(note, "task"))}
        />
        <MenuItem
          label="Reminder"
          icon={<CalendarClockIcon className="size-3.5" />}
          onSelect={() => choose(() => onConvertKind(note, "reminder"))}
        />
      </MenuGroup>
    );
  } else {
    content = (
      <>
        <MenuGroup label="Open / Edit">
          <MenuItem
            label="View full note"
            icon={<BookOpenIcon className="size-3.5" />}
            href={`/notes/${note.id}`}
            onSelect={closeAndReturnFocus}
            {...state("view")}
          />
          <MenuItem
            label="Edit"
            icon={<PencilIcon className="size-3.5" />}
            onSelect={() => choose(() => onEdit(note))}
            {...state("edit")}
          />
        </MenuGroup>

        <MenuGroup label="Organize" bordered>
          <MenuItem
            label={note.pinned ? "Unpin" : "Pin"}
            icon={<PinIcon className="size-3.5" />}
            role="menuitemcheckbox"
            checked={note.pinned}
            {...state("pin")}
            onSelect={() => void onTogglePin(note)}
          />
          <MenuItem
            label="Move to notebook"
            icon={<BookOpenIcon className="size-3.5" />}
            onSelect={() => setSubmenu("notebook")}
            {...state("notebook")}
          />
          <MenuItem
            label="Add tag"
            icon={<TagIcon className="size-3.5" />}
            onSelect={() => setSubmenu("tag")}
            {...state("tag")}
          />
        </MenuGroup>

        {kind === "task" ? (
          <MenuGroup label="Task" bordered>
            <MenuItem
              label={isNoteComplete(properties) ? "Reopen task" : "Mark complete"}
              icon={<CheckIcon className="size-3.5" />}
              {...state("complete")}
              onSelect={() =>
                choose(() => {
                  if (isNoteComplete(properties)) {
                    onPatchProperty(
                      note,
                      { status: "todo", completedAt: null },
                      "Task reopened.",
                    );
                    return;
                  }

                  const patch: NotePropertyPatch = {
                    status: "done",
                    completedAt: localDateTimeValue(),
                  };
                  let message = "Task marked complete.";
                  const next = properties.recurrence
                    ? advanceRecurrence(properties)
                    : null;
                  if (next) {
                    patch.remindAt = next;
                    patch.snooze = null;
                    message = `Done for now · next ${formatTemporalLabel(next)}`;
                  }
                  onPatchProperty(note, patch, message);
                })
              }
            />
            <MenuItem
              label="Change status"
              icon={<CheckIcon className="size-3.5" />}
              onSelect={() => setSubmenu("status")}
              {...state("status")}
            />
            <MenuItem
              label="Change priority"
              icon={<CheckIcon className="size-3.5" />}
              onSelect={() => setSubmenu("priority")}
              {...state("priority")}
            />
            <MenuItem
              label="Set due date"
              icon={<CalendarClockIcon className="size-3.5" />}
              onSelect={() => setSubmenu("due")}
              {...state("due")}
            />
          </MenuGroup>
        ) : null}

        {kind === "reminder" ? (
          <MenuGroup label="Reminder" bordered>
            <MenuItem
              label="Snooze"
              icon={<CalendarClockIcon className="size-3.5" />}
              onSelect={() => setSubmenu("snooze")}
              {...state("snooze")}
            />
            <MenuItem
              label="Dismiss"
              icon={<CheckIcon className="size-3.5" />}
              {...state("dismiss")}
              onSelect={() => choose(() => onDismissReminder(note))}
            />
            <MenuItem
              label="Reschedule"
              icon={<CalendarClockIcon className="size-3.5" />}
              onSelect={() => setSubmenu("reschedule")}
              {...state("reschedule")}
            />
          </MenuGroup>
        ) : null}

        {kind === "note" ? (
          <MenuGroup label="Note" bordered>
            <MenuItem
              label="Duplicate"
              icon={<CopyIcon className="size-3.5" />}
              {...state("duplicate")}
              onSelect={() => choose(() => onDuplicate(note))}
            />
            <MenuItem
              label="Convert to task or reminder"
              icon={<PlusIcon className="size-3.5" />}
              onSelect={() => setSubmenu("convert")}
              {...state("convert")}
            />
          </MenuGroup>
        ) : null}

        <MenuGroup label="Danger" bordered>
          <MenuItem
            label="Delete"
            icon={<Trash2Icon className="size-3.5" />}
            danger
            onSelect={() => choose(() => onDelete(note))}
            {...state("delete")}
          />
        </MenuGroup>
      </>
    );
  }

  return (
    <AnchoredMenu
      open
      anchorRef={anchorRef}
      label={`Actions for ${title}`}
      menuId={menuId}
      onClose={onClose}
      onReturnFocus={onReturnFocus}
      autoFocus={autoFocus}
      width={MENU_WIDTH}
      maxHeight={MENU_MAX_HEIGHT}
      surfaceDataAttribute="data-note-card-actions"
      focusKey={submenu}
      className="data-[sheet=true]:min-w-[18rem]"
    >
      <div data-action-submenu={submenu}>{content}</div>
    </AnchoredMenu>
  );
}
