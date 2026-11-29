"use client";

import Image from "next/image";

import { imageUrl } from "@/lib/images-shared";
import { cn } from "@/lib/utils";

type NoteImageThumbProps = {
  imageIds: string[];
  title: string;
  alt?: string;
  className?: string;
};

/** Compact image preview for rows and cards that have no room for a cover. */
export function NoteImageThumb({
  imageIds,
  title,
  alt,
  className,
}: NoteImageThumbProps) {
  if (imageIds.length === 0) return null;

  const extra = imageIds.length - 1;

  return (
    <span
      data-note-image-thumb=""
      className={cn(
        "relative inline-flex size-10 shrink-0 overflow-hidden rounded-md border bg-muted",
        className,
      )}
    >
      <Image
        src={imageUrl(imageIds[0])}
        alt={`${alt || `Image attached to ${title}`}${extra > 0 ? `, plus ${extra} more` : ""}`}
        width={40}
        height={40}
        loading="lazy"
        unoptimized
        className="size-full object-cover"
      />
      {extra > 0 && (
        <span
          className="absolute bottom-0 right-0 rounded-tl bg-black/60 px-1 text-[9px] font-medium text-white"
          aria-hidden
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
