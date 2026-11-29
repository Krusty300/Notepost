"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  LoaderCircleIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { imageUrl, safeImageName } from "@/lib/images-shared";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useFocusTrap } from "@/lib/use-focus-trap";

export type LightboxImage = {
  id: string;
  alt: string;
};

type ImageLightboxProps = {
  images: LightboxImage[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
};

const noopSubscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

function imageDownloadName(image: LightboxImage, mimeType: string) {
  const base =
    safeImageName(image.alt || `note-image-${image.id}`)
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "note-image";
  return `${base}${IMAGE_EXTENSIONS[mimeType] ?? ""}`;
}

async function downloadImage(image: LightboxImage) {
  const response = await fetch(imageUrl(image.id));
  if (!response.ok) throw new Error("Could not download this image.");
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = imageDownloadName(image, blob.type);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Full-size image viewer for note detail. It portals above both the page and
 * the intercepted slide-over panel, so focus and Escape are owned by the
 * topmost surface instead of the note shell underneath it.
 */
export function ImageLightbox({
  images,
  index,
  onIndexChange,
}: ImageLightboxProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const mounted = useSyncExternalStore(
    noopSubscribe,
    clientSnapshot,
    serverSnapshot,
  );
  const open = mounted && index !== null && index >= 0 && index < images.length;

  useBodyScrollLock(open);
  useFocusTrap({
    ref: dialogRef,
    active: open,
    autoFocus: true,
    onEscape: () => {
      onIndexChange(null);
      return true;
    },
  });

  useEffect(() => {
    if (!open || index === null || images.length < 2) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onIndexChange((index! - 1 + images.length) % images.length);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onIndexChange((index! + 1) % images.length);
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [images.length, index, onIndexChange, open]);

  if (!open || index === null) return null;

  const current = images[index];
  const label = current.alt || "Note attachment";

  return createPortal(
    <div
      data-note-image-lightbox=""
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Image viewer: ${label}`}
        data-focus-trap=""
        tabIndex={-1}
        onClick={(event) => {
          if (event.target === event.currentTarget) onIndexChange(null);
        }}
        className="relative flex h-full w-full flex-col p-4 pb-[max(1rem,var(--safe-bottom))] pt-[max(1rem,var(--safe-top))] focus:outline-none sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-medium text-white/90">
            {label}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {images.length > 1 && (
              <span className="text-xs tabular-nums text-white/70">
                {index + 1} / {images.length}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Download image"
              title="Download image"
              data-note-image-lightbox-download=""
              disabled={downloading}
              className="text-white hover:bg-white/15 hover:text-white disabled:opacity-50"
              onClick={() => {
                setDownloading(true);
                void downloadImage(current).finally(() => setDownloading(false));
              }}
            >
              {downloading ? (
                <LoaderCircleIcon className="animate-spin" aria-hidden />
              ) : (
                <DownloadIcon aria-hidden />
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close image viewer"
              data-note-image-lightbox-close=""
              className="text-white hover:bg-white/15 hover:text-white"
              onClick={() => onIndexChange(null)}
            >
              <XIcon aria-hidden />
            </Button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 py-4">
          <Image
            key={current.id}
            src={imageUrl(current.id)}
            alt={label}
            fill
            loading="eager"
            unoptimized
            sizes="100vw"
            className="object-contain"
          />
        </div>

        {images.length > 1 && (
          <div className="flex items-center justify-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous image"
              data-note-image-lightbox-previous=""
              className="size-11 text-white hover:bg-white/15 hover:text-white"
              onClick={() =>
                onIndexChange((index - 1 + images.length) % images.length)
              }
            >
              <ChevronLeftIcon aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next image"
              data-note-image-lightbox-next=""
              className="size-11 text-white hover:bg-white/15 hover:text-white"
              onClick={() => onIndexChange((index + 1) % images.length)}
            >
              <ChevronRightIcon aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
