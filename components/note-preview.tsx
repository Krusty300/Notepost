"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FocusEventHandler,
  type PointerEventHandler,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import {
  BookOpenIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  Link2Icon,
  PinIcon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  extractImageIds,
  imageUrl,
  stripImageReferences,
} from "@/lib/images-shared";
import {
  countWords,
  formatRelativeDate,
  notePreviewHref,
  type Note,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useVisualViewport } from "@/lib/use-visual-viewport";

const PREVIEW_WIDTH = 352;
const PREVIEW_MAX_HEIGHT = 560;
const VIEWPORT_MARGIN = 12;
const EXCERPT_LENGTH = 700;

type Position = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

type NotePreviewPanelProps = {
  note: Note;
  headingId?: string;
  className?: string;
  style?: CSSProperties;
  role?: "dialog";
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
  const excerpt = readableContent.slice(0, EXCERPT_LENGTH);
  const truncated = readableContent.length > excerpt.length;
  const words = countWords(readableContent);
  const readingMinutes = Math.max(1, Math.ceil(words / 220));
  const fullHref = `/notes/${note.id}`;
  const previewHref = notePreviewHref(note.id);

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
      aria-modal={role === "dialog" ? true : undefined}
      aria-labelledby={role === "dialog" ? resolvedHeadingId : undefined}
      data-note-preview=""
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {imageIds[0] && (
          <div className="relative aspect-[16/8] w-full overflow-hidden border-b bg-muted">
            <Image
              src={imageUrl(imageIds[0], imageToken)}
              alt={`Image attached to ${note.title}`}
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
          <div className="flex flex-wrap items-center gap-1.5">
            {note.pinned && (
              <Badge variant="secondary" className="rounded-full">
                <PinIcon className="size-3" aria-hidden />
                Pinned
              </Badge>
            )}
            {note.tags.slice(0, 4).map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="max-w-[9rem] truncate rounded-full text-[11px]"
              >
                #{tag}
              </Badge>
            ))}
            {note.tags.length > 4 && (
              <span className="text-[11px] text-muted-foreground">
                +{note.tags.length - 4}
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
                ({new Date(note.createdAt).toLocaleString()})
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
                ({new Date(note.updatedAt).toLocaleString()})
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
      </div>

      {(showFullLink || showCopyLink) && (
        <div className="flex shrink-0 items-center gap-2 border-t bg-popover/95 px-4 py-3">
          {showFullLink && (
            <Button asChild size="sm" className="flex-1">
              <Link href={fullHref}>
                <BookOpenIcon className="size-3.5" aria-hidden />
                Open full note
              </Link>
            </Button>
          )}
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
};

export function NotePreview({
  note,
  anchor,
  onClose,
  onCancelClose,
  onReturnFocus,
  autoFocus = false,
}: NotePreviewProps) {
  const headingId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const viewport = useVisualViewport();

  const closeAndReturnFocus = useCallback(() => {
    onClose();
    onReturnFocus();
  }, [onClose, onReturnFocus]);

  useFocusTrap({
    ref: panelRef,
    active: true,
    autoFocus,
    onEscape: closeAndReturnFocus,
  });

  useEffect(() => {
    if (!anchor || !panelRef.current) return;

    const anchorRect = anchor.getBoundingClientRect();
    const panelRect = panelRef.current.getBoundingClientRect();
    const viewportWidth = viewport.width || document.documentElement.clientWidth;
    const viewportHeight =
      viewport.height || document.documentElement.clientHeight;
    const width = Math.min(PREVIEW_WIDTH, Math.max(180, viewportWidth - 24));
    const maxHeight = Math.max(240, Math.min(PREVIEW_MAX_HEIGHT, viewportHeight - 24));

    let left = anchorRect.right + VIEWPORT_MARGIN;
    if (left + width > viewportWidth - VIEWPORT_MARGIN) {
      left = anchorRect.left - width - VIEWPORT_MARGIN;
    }
    if (left < VIEWPORT_MARGIN) {
      left = Math.min(
        Math.max(anchorRect.left, VIEWPORT_MARGIN),
        Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN),
      );
    }

    let top = anchorRect.top - 8;
    if (top + panelRect.height > viewportHeight - VIEWPORT_MARGIN) {
      top = anchorRect.bottom - panelRect.height;
    }
    top = Math.min(
      Math.max(top, VIEWPORT_MARGIN),
      Math.max(
        VIEWPORT_MARGIN,
        viewportHeight - Math.min(panelRect.height, maxHeight) - VIEWPORT_MARGIN,
      ),
    );

    setPosition({
      top: viewport.offsetTop + top,
      left: viewport.offsetLeft + left,
      width,
      maxHeight,
    });
  }, [anchor, note, viewport]);

  useEffect(() => {
    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener("scroll", handleScroll, true);

    return () => {
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <NotePreviewPanel
      panelRef={panelRef}
      note={note}
      headingId={headingId}
      role="dialog"
      className="note-preview-enter fixed z-[80]"
      style={{
        position: "fixed",
        top: position?.top ?? 0,
        left: position?.left ?? 0,
        width: position?.width ?? PREVIEW_WIDTH,
        maxHeight: position?.maxHeight ?? PREVIEW_MAX_HEIGHT,
        visibility: position ? "visible" : "hidden",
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
