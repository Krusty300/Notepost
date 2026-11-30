"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  EyeIcon,
  FileTextIcon,
  HistoryIcon,
  ImagesIcon,
  ListIcon,
  Maximize2Icon,
  Minimize2Icon,
  PencilIcon,
  PinIcon,
  PrinterIcon,
  SearchIcon,
  Share2Icon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import { NoteHistory } from "@/components/note-history";
import {
  NotePropertiesPanel,
  type NotePropertiesPatch,
} from "@/components/note-properties-panel";
import { ShareNote } from "@/components/share-note";
import type { TaskPropertyField } from "@/components/task-form-popover";
import { ViewSwitcher } from "@/components/view-switcher";
import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import {
  notePreviewHref,
  type Note,
  type NoteRevision,
  type Notebook,
} from "@/lib/notes-shared";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { cn } from "@/lib/utils";

const MENU_WIDTH = 288;
const MENU_MAX_HEIGHT = 448;
const PROPERTIES_WIDTH = 380;
const PROPERTIES_MAX_HEIGHT = 620;

type NoteDetailActionsMenuProps = {
  userId: string;
  note: Note;
  notebooks: Notebook[];
  shareActive: boolean;
  shareExpiresAt: string | null;
  copied: boolean;
  copiedText: boolean;
  busy: boolean;
  propertiesBusy: boolean;
  propertiesField: TaskPropertyField | null;
  /** The side panel keeps the workspace view switcher in the list behind it. */
  showViewSwitcher?: boolean;
  /** Only the full page offers the distraction-free reading mode. */
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onTogglePin: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onCopyText: () => void;
  onDownload: () => void;
  onDownloadArchive: () => void;
  onDownloadHtml: () => void;
  onPrint: () => void;
  onDelete: () => void;
  onRestoreDraft: (revision: NoteRevision) => void;
  onOpenProperties: (field?: TaskPropertyField) => void;
  onOpenContents: (returnFocus?: HTMLElement | null) => void;
  onOpenFind: (returnFocus?: HTMLElement | null) => void;
  onPropertiesChange: (patch: NotePropertiesPatch) => void;
  onRestored: (note: Note) => void;
};

type ActionRowProps = {
  label: string;
  ariaLabel?: string;
  icon: ReactNode;
  onClick?: () => void;
  href?: string;
  active?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  danger?: boolean;
  hint?: string;
};

/** One evenly spaced row in the scrollable actions menu. */
function ActionRow({
  label,
  ariaLabel,
  icon,
  onClick,
  href,
  active,
  pressed,
  disabled,
  danger,
  hint,
}: ActionRowProps) {
  const className = cn(
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors",
    danger
      ? "text-destructive hover:bg-destructive/10"
      : "hover:bg-muted/60",
    active && !danger && "bg-accent text-accent-foreground",
  );
  const content = (
    <>
      <span className="shrink-0 text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {hint ? (
          <span className="block truncate text-[11px] text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
    </>
  );

  if (href) {
    return (
      <Link href={href} aria-label={ariaLabel ?? label} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={className}
    >
      {content}
    </button>
  );
}

type ActionSectionProps = {
  title: string;
  children: ReactNode;
  bordered?: boolean;
};

function ActionSection({ title, children, bordered }: ActionSectionProps) {
  return (
    <div className={cn("px-1 pb-1", bordered && "border-t border-border pt-1")}>
      <p className="px-2 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {children}
    </div>
  );
}

/**
 * Groups every note-detail action behind one compact, scrollable menu so the
 * header no longer spreads controls across a wide toolbar. History, Share,
 * and Properties open on the same note detail page instead of adding more
 * inline controls.
 */
export function NoteDetailActionsMenu({
  userId,
  note,
  notebooks,
  shareActive,
  shareExpiresAt,
  copied,
  copiedText,
  busy,
  propertiesBusy,
  propertiesField,
  showViewSwitcher = true,
  focusMode,
  onToggleFocusMode,
  onTogglePin,
  onEdit,
  onCopy,
  onCopyText,
  onDownload,
  onDownloadArchive,
  onDownloadHtml,
  onPrint,
  onDelete,
  onRestoreDraft,
  onOpenProperties,
  onOpenContents,
  onOpenFind,
  onPropertiesChange,
  onRestored,
}: NoteDetailActionsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySession, setHistorySession] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  // Detail badges open the same dialog by setting a field in the parent.
  const showProperties = propertiesOpen || Boolean(propertiesField);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const propertiesRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const propertiesId = useId();

  const menuPosition = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef: menuRef,
    active: menuOpen,
    width: MENU_WIDTH,
    maxHeight: MENU_MAX_HEIGHT,
    align: "end",
    offset: 8,
  });
  const propertiesPosition = useAnchoredPosition({
    anchorRef: triggerRef,
    panelRef: propertiesRef,
    active: showProperties,
    width: PROPERTIES_WIDTH,
    maxHeight: PROPERTIES_MAX_HEIGHT,
    align: "end",
    offset: 8,
    preferSheet: true,
    sheetMaxWidth: 420,
  });

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeMenuAndReturnFocus = useCallback(() => {
    closeMenu();
    requestAnimationFrame(() =>
      triggerRef.current?.focus({ preventScroll: true }),
    );
  }, [closeMenu]);
  const dismissProperties = useCallback(() => {
    setPropertiesOpen(false);
    // Clear a badge-selected field so the next badge click reopens the form.
    onOpenProperties(undefined);
  }, [onOpenProperties]);

  const closeProperties = useCallback(() => {
    dismissProperties();
    requestAnimationFrame(() =>
      triggerRef.current?.focus({ preventScroll: true }),
    );
  }, [dismissProperties]);

  useBodyScrollLock(showProperties);

  useFocusTrap({
    ref: menuRef,
    active: menuOpen,
    autoFocus: true,
    onEscape: closeMenuAndReturnFocus,
  });

  useFocusTrap({
    ref: propertiesRef,
    active: showProperties,
    autoFocus: true,
    onEscape: closeProperties,
  });

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      if (
        target instanceof Element &&
        target.closest(
          "[data-note-history-dialog], [data-share-panel], [data-combobox-panel], [data-calendar-panel], [data-task-form-popover]",
        )
      ) {
        return;
      }
      closeMenu();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [closeMenu, menuOpen]);

  function openDialog(setDialogOpen: (open: boolean) => void) {
    closeMenu();
    setDialogOpen(true);
  }

  function openHistory() {
    // Remount so each open starts with a fresh loading state and revision fetch.
    setHistorySession((current) => current + 1);
    openDialog(setHistoryOpen);
  }

  function openProperties(field?: TaskPropertyField) {
    onOpenProperties(field);
    openDialog(setPropertiesOpen);
  }

  function openReadingTool(tool: "contents" | "find") {
    const returnFocus = triggerRef.current;
    closeMenuAndReturnFocus();
    if (tool === "contents") onOpenContents(returnFocus);
    else onOpenFind(returnFocus);
  }

  return (
    <>
      <div
        role="toolbar"
        aria-label="Note actions"
        className="flex max-w-full items-center gap-2"
      >
        {showViewSwitcher ? <ViewSwitcher userId={userId} /> : null}
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          size="sm"
          aria-label="Actions"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => setMenuOpen((current) => !current)}
          className="min-h-11 gap-1.5 md:min-h-0"
        >
          <EllipsisIcon aria-hidden />
          Actions
        </Button>
      </div>

      {menuOpen && typeof document !== "undefined"
        ? createPortal(
            <ScrollSlider
              as="div"
              ref={menuRef}
              id={menuId}
              role="dialog"
              aria-label="Note actions"
              aria-modal="true"
              data-note-actions-menu=""
              data-focus-trap=""
              className="note-preview-enter fixed z-[95] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl"
              style={menuPosition.style}
            >
              <div className="border-b border-border px-3 py-2">
                <p className="text-sm font-semibold">Note actions</p>
              </div>

              <ActionSection title="Note">
                <ActionRow
                  label={note.pinned ? "Unpin" : "Pin"}
                  ariaLabel={note.pinned ? "Unpin" : "Pin"}
                  icon={<PinIcon className="size-4" />}
                  pressed={note.pinned}
                  disabled={busy}
                  onClick={onTogglePin}
                />
                <ActionRow
                  label="Edit"
                  icon={<PencilIcon className="size-4" />}
                  onClick={() => {
                    closeMenu();
                    dismissProperties();
                    onEdit();
                  }}
                />
                <ActionRow
                  label="Preview"
                  icon={<EyeIcon className="size-4" />}
                  href={notePreviewHref(note.id)}
                />
                <ActionRow
                  label="Properties"
                  icon={<SlidersHorizontalIcon className="size-4" />}
                  hint="Title, notebook, tags, and task details"
                  onClick={() => openProperties()}
                />
              </ActionSection>

              <ActionSection title="Reading" bordered>
                <ActionRow
                  label="Contents"
                  icon={<ListIcon className="size-4" />}
                  onClick={() => openReadingTool("contents")}
                />
                <ActionRow
                  label="Find in note"
                  icon={<SearchIcon className="size-4" />}
                  onClick={() => openReadingTool("find")}
                />
                {onToggleFocusMode ? (
                  <ActionRow
                    label={focusMode ? "Exit focus mode" : "Focus mode"}
                    icon={
                      focusMode ? (
                        <Minimize2Icon className="size-4" />
                      ) : (
                        <Maximize2Icon className="size-4" />
                      )
                    }
                    pressed={focusMode}
                    hint="Hide chrome for long notes"
                    onClick={() => {
                      closeMenuAndReturnFocus();
                      onToggleFocusMode();
                    }}
                  />
                ) : null}
              </ActionSection>

              <ActionSection title="Share and export" bordered>
                <ActionRow
                  label="History"
                  ariaLabel={`Version history for ${note.title || "Untitled note"}`}
                  icon={<HistoryIcon className="size-4" />}
                  onClick={openHistory}
                />
                <ActionRow
                  label="Share"
                  icon={<Share2Icon className="size-4" />}
                  onClick={() => openDialog(setShareOpen)}
                />
                <ActionRow
                  label={copiedText ? "Copied text" : "Copy as text"}
                  icon={
                    copiedText ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <FileTextIcon className="size-4" />
                    )
                  }
                  onClick={onCopyText}
                />
                <ActionRow
                  label={copied ? "Copied Markdown" : "Copy as Markdown"}
                  icon={
                    copied ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <CopyIcon className="size-4" />
                    )
                  }
                  onClick={onCopy}
                />
                <ActionRow
                  label="Markdown (.md)"
                  icon={<DownloadIcon className="size-4" />}
                  onClick={onDownload}
                />
                <ActionRow
                  label="Markdown + images (.zip)"
                  icon={<ImagesIcon className="size-4" />}
                  hint="Bundle this note with its attachments"
                  onClick={() => {
                    closeMenu();
                    onDownloadArchive();
                  }}
                />
                <ActionRow
                  label="HTML (.html)"
                  icon={<FileTextIcon className="size-4" />}
                  hint="Standalone file with embedded images"
                  onClick={() => {
                    closeMenu();
                    onDownloadHtml();
                  }}
                />
                <ActionRow
                  label="Print note"
                  icon={<PrinterIcon className="size-4" />}
                  onClick={() => {
                    closeMenu();
                    onPrint();
                  }}
                />
              </ActionSection>

              <ActionSection title="Danger" bordered>
                <ActionRow
                  label="Move to trash"
                  icon={<Trash2Icon className="size-4" />}
                  danger
                  onClick={() => {
                    closeMenuAndReturnFocus();
                    onDelete();
                  }}
                />
              </ActionSection>
            </ScrollSlider>,
            document.body,
          )
        : null}

      <NoteHistory
        key={historySession}
        noteId={note.id}
        noteTitle={note.title}
        currentNote={note}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        trigger={false}
        returnFocusRef={triggerRef}
        onRestored={onRestored}
        onRestoreDraft={onRestoreDraft}
      />

      <ShareNote
        noteId={note.id}
        noteTitle={note.title}
        initialActive={shareActive}
        initialExpiresAt={shareExpiresAt}
        open={shareOpen}
        onOpenChange={setShareOpen}
        trigger={false}
        returnFocusRef={triggerRef}
        anchorRef={triggerRef}
      />

      {showProperties && typeof document !== "undefined"
        ? createPortal(
            <ScrollSlider
              as="div"
              ref={propertiesRef}
              id={propertiesId}
              role="dialog"
              aria-modal="true"
              aria-label="Note properties"
              data-note-properties-dialog=""
              data-focus-trap=""
              className="note-preview-enter fixed z-[95] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl"
              style={propertiesPosition.style}
            >
              <div className="mb-1 flex items-center justify-between gap-2 px-1">
                <p className="text-sm font-semibold">Edit properties</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close properties"
                  onClick={closeProperties}
                  className="size-7"
                >
                  <XIcon className="size-4" />
                </Button>
              </div>
              <NotePropertiesPanel
                key={`${note.id}:${propertiesField ?? ""}`}
                tags={note.tags}
                note={note}
                notebooks={notebooks}
                initialField={propertiesField}
                disabled={busy || propertiesBusy}
                onChange={onPropertiesChange}
                formVariant="inline"
              />
            </ScrollSlider>,
            document.body,
          )
        : null}
    </>
  );
}
