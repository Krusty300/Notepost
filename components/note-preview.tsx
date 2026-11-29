"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEventHandler,
  type PointerEventHandler,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  Link2Icon,
  PinIcon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { OpenNoteButton } from "@/components/open-note-button";
import { TaskPropertyBadges } from "@/components/task-property-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollSlider } from "@/components/ui/scroll-slider";
import {
  extractImageIds,
  getImageAlt,
  imageUrl,
  stripImageReferences,
} from "@/lib/images-shared";
import { NOTE_KIND_LABELS } from "@/lib/note-kinds";
import {
  countWords,
  formatExactDate,
  formatRelativeDate,
  notePreviewHref,
  type Note,
} from "@/lib/notes-shared";
import {
  effectiveRemindAt,
  formatTemporalLabel,
  readNoteProperties,
  visibleTags,
} from "@/lib/note-properties";
import { cn } from "@/lib/utils";
import { useAnchoredPosition } from "@/lib/use-anchored-position";
import { useFocusTrap } from "@/lib/use-focus-trap";

const PREVIEW_WIDTH = 352;
const PREVIEW_MAX_HEIGHT = 560;
const SCROLL_CLOSE_SETTLE_MS = 300;
const OUTSIDE_FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");
const EXCERPT_LENGTH = 700;
const COMPACT_EXCERPT_LENGTH = 260;

function noteKindContext(note: Note) {
  const properties = readNoteProperties(note.tags);
  const dateValue =
    properties.kind === "reminder"
      ? effectiveRemindAt(properties)
      : (properties.due?.value ?? null);

  return {
    kind: properties.kind,
    kindLabel: NOTE_KIND_LABELS[properties.kind],
    contextLabel: dateValue
      ? `${properties.kind === "reminder" ? "Remind" : "Due"} ${formatTemporalLabel(dateValue)}`
      : null,
  };
}

type NotePreviewPanelProps = {
  note: Note;
  headingId?: string;
  className?: string;
  style?: CSSProperties;
  role?: "dialog";
  modal?: boolean;
  compact?: boolean;
  notebookName?: string | null;
  imageToken?: string | null;
  showFullLink?: boolean;
  showCopyLink?: boolean;
  panelRef?: Ref<HTMLDivElement>;
  onPointerEnter?: PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: PointerEventHandler<HTMLDivElement>;
  onFocusCapture?: FocusEventHandler<HTMLDivElement>;
};

export function NotePreviewPanel({
  note,
  headingId,
  className,
  style,
  role,
  modal = true,
  compact = false,
  notebookName,
  imageToken,
  showFullLink = true,
  showCopyLink = true,
  panelRef,
  onPointerEnter,
  onPointerLeave,
  onFocusCapture,
}: NotePreviewPanelProps) {
  const generatedHeadingId = useId();
  const resolvedHeadingId = headingId ?? generatedHeadingId;
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const imageIds = extractImageIds(note.content);
  const readableContent = imageIds
    .reduce((value, id) => stripImageReferences(value, id), note.content)
    .trim();
  const excerptLimit = compact ? COMPACT_EXCERPT_LENGTH : EXCERPT_LENGTH;
  const excerpt = readableContent.slice(0, excerptLimit);
  const truncated = readableContent.length > excerpt.length;
  const words = countWords(readableContent);
  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  const previewHref = notePreviewHref(note.id);
  const displayTags = visibleTags(note.tags);
  const context = noteKindContext(note);

  async function copyPreviewLink() {
    try {
      await navigator.clipboard.writeText(
        new URL(previewHref, window.location.origin).toString(),
      );
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div
      ref={panelRef}
      role={role}
      aria-modal={role === "dialog" ? modal : undefined}
      aria-labelledby={role === "dialog" ? resolvedHeadingId : undefined}
      data-note-preview=""
      data-note-preview-variant={compact ? "calendar" : "default"}
      tabIndex={-1}
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl backdrop-blur-sm",
        className,
      )}
      style={style}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onFocusCapture={onFocusCapture}
    >
      <ScrollSlider className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {imageIds[0] && (
          <div className="relative aspect-[16/8] w-full overflow-hidden border-b bg-muted">
            <Image
              src={imageUrl(imageIds[0], imageToken)}
              alt={getImageAlt(note.content, imageIds[0]) || `Image attached to ${note.title}`}
              fill
              loading="lazy"
              unoptimized
              sizes={`${PREVIEW_WIDTH}px`}
              className="object-cover"
            />
            {imageIds.length > 1 && (
              <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                +{imageIds.length - 1} more
              </span>
            )}
          </div>
        )}

        <div className="p-4">
          {compact && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <span
                data-note-preview-kind={context.kind}
                className="rounded-full border border-border bg-muted px-2 py-0.5 font-medium text-foreground"
              >
                {context.kindLabel}
              </span>
              {context.contextLabel && (
                <span data-note-preview-context="">{context.contextLabel}</span>
              )}
              {notebookName && (
                <span className="min-w-0 truncate" title={notebookName}>
                  · {notebookName}
                </span>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            {note.pinned && (
              <Badge variant="secondary" className="rounded-full">
                <PinIcon className="size-3" aria-hidden />
                Pinned
              </Badge>
            )}
            <TaskPropertyBadges tags={note.tags} max={compact ? undefined : 3} />
            {displayTags.slice(0, 4).map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="max-w-[9rem] truncate rounded-full text-[11px]"
              >
                #{tag}
              </Badge>
            ))}
            {displayTags.length > 4 && (
              <span className="text-[11px] text-muted-foreground">
                +{displayTags.length - 4}
              </span>
            )}
          </div>

          <h2
            id={resolvedHeadingId}
            className="mt-3 break-words font-sans text-lg font-semibold leading-snug tracking-tight"
          >
            {note.title}
          </h2>

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ClockIcon className="size-3.5" aria-hidden />
              {words} word{words === 1 ? "" : "s"} · {readingMinutes} min read
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              suppressHydrationWarning
              data-note-date=""
            >
              <CalendarIcon className="size-3.5" aria-hidden />
              Created {formatRelativeDate(note.createdAt)}
              <span className="sr-only">
                {" "}
                ({formatExactDate(note.createdAt)})
              </span>
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              suppressHydrationWarning
              data-note-date=""
            >
              <CalendarIcon className="size-3.5" aria-hidden />
              Updated {formatRelativeDate(note.updatedAt)}
              <span className="sr-only">
                {" "}
                ({formatExactDate(note.updatedAt)})
              </span>
            </span>
          </div>

          <div className="relative mt-3 max-h-44 overflow-hidden">
            {excerpt ? (
              <MarkdownPreview
                content={`${excerpt}${truncated ? "…" : ""}`}
                className="text-sm [&>blockquote]:line-clamp-2 [&>h1]:line-clamp-2 [&>h2]:line-clamp-2 [&>h3]:line-clamp-2 [&>ol]:line-clamp-3 [&>p]:line-clamp-4 [&>pre]:line-clamp-3 [&>ul]:line-clamp-3"
              />
            ) : (
              <p className="text-sm italic text-muted-foreground">
                No content yet.
              </p>
            )}
            {truncated && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-popover" />
            )}
          </div>

          {imageIds.length > 1 && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Open the full note to see all {imageIds.length} images.
            </p>
          )}
        </div>
      </ScrollSlider>

      {(showFullLink || showCopyLink) && (
        <div className="flex shrink-0 items-center gap-2 border-t bg-popover/95 px-4 py-3">
          {showFullLink && <OpenNoteButton noteId={note.id} />}
          {showCopyLink && (
            <>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8 shrink-0"
                onClick={() => void copyPreviewLink()}
                aria-label={copied ? "Preview link copied" : "Copy preview link"}
                title={copied ? "Preview link copied" : "Copy preview link"}
              >
                {copied ? (
                  <CheckIcon className="size-3.5" aria-hidden />
                ) : (
                  <Link2Icon className="size-3.5" aria-hidden />
                )}
              </Button>
              <span className="sr-only" role="status" aria-live="polite">
                {copied ? "Preview link copied" : ""}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

type NotePreviewProps = {
  note: Note;
  anchor: HTMLElement | null;
  onClose: () => void;
  onCancelClose: () => void;
  onReturnFocus: () => void;
  autoFocus?: boolean;
  variant?: "default" | "calendar";
  trapFocus?: boolean;
  notebookName?: string | null;
};

export function NotePreview({
  note,
  anchor,
  onClose,
  onCancelClose,
  onReturnFocus,
  autoFocus = false,
  variant = "default",
  trapFocus = true,
  notebookName,
}: NotePreviewProps) {
  const headingId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor]);
  const scrollCloseReadyRef = useRef(false);
  const { style, ready } = useAnchoredPosition({
    anchorRef,
    anchorKey: anchor,
    panelRef,
    active: true,
    width: PREVIEW_WIDTH,
    maxHeight: PREVIEW_MAX_HEIGHT,
    align: "end",
    offset: 8,
    margin: 12,
    placement: "right",
    // Hover previews close when the page scrolls instead of following it.
    followScroll: false,
  });

  const closeAndReturnFocus = useCallback(() => {
    onClose();
    onReturnFocus();
  }, [onClose, onReturnFocus]);

  useFocusTrap({
    ref: panelRef,
    active: trapFocus,
    autoFocus,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (trapFocus) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [trapFocus, onClose]);

  useEffect(() => {
    // Focusing an off-screen title link can scroll the page while the preview
    // is opening. Ignore that first burst so keyboard focus keeps the card.
    scrollCloseReadyRef.current = false;
    const timer = setTimeout(() => {
      scrollCloseReadyRef.current = true;
    }, SCROLL_CLOSE_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [anchor, note]);

  useEffect(() => {
    const handleScroll = (event: Event) => {
      if (!scrollCloseReadyRef.current) return;
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener("scroll", handleScroll, true);

    return () => {
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [onClose]);

  useEffect(() => {
    if (!trapFocus) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        anchor?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      const focusableTarget =
        target instanceof Element && target.closest(OUTSIDE_FOCUSABLE_SELECTOR);
      if (focusableTarget) {
        // Let the clicked control take focus naturally.
        onClose();
        return;
      }
      // Keep the anchor focused when clicking non-focusable page content.
      event.preventDefault();
      closeAndReturnFocus();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [anchor, closeAndReturnFocus, onClose, trapFocus]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <NotePreviewPanel
      panelRef={panelRef}
      note={note}
      headingId={headingId}
      role="dialog"
      modal={trapFocus}
      compact={variant === "calendar"}
      notebookName={notebookName}
      className="note-preview-enter fixed z-[80]"
      style={{
        ...style,
        position: "fixed",
        visibility: ready ? "visible" : "hidden",
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onCancelClose();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") onClose();
      }}
      onFocusCapture={onCancelClose}
    />,
    document.body,
  );
}
