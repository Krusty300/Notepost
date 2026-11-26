"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  ImageIcon,
  PencilIcon,
  PinIcon,
  Trash2Icon,
} from "lucide-react";

import { MarkdownPreview } from "@/components/markdown-preview";
import { NoteHistory } from "@/components/note-history";
import { NotePropertiesPanel } from "@/components/note-properties-panel";
import { ShareNote } from "@/components/share-note";
import { ViewSwitcher } from "@/components/view-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  NOTES_DRAFT_KEY,
  countWords,
  formatRelativeDate,
  notePreviewHref,
  type Note,
} from "@/lib/notes-shared";
import { markdownFileName, noteToMarkdown } from "@/lib/notes-files";
import {
  isReservedPropertyTag,
  visibleTags,
  writePropertyTags,
} from "@/lib/note-properties";
import { extractImageIds, imageUrl, stripImageReferences } from "@/lib/images-shared";

type NoteDetailProps = {
  userId: string;
  note: Note;
  notebookName: string | null;
  shareActive: boolean;
  shareExpiresAt: string | null;
};

function downloadFile(contents: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([contents], { type: "text/markdown;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NoteDetail({
  userId,
  note,
  notebookName,
  shareActive,
  shareExpiresAt,
}: NoteDetailProps) {
  const router = useRouter();
  const [current, setCurrent] = useState(note);
  const [busy, setBusy] = useState(false);
  const [propertiesBusy, setPropertiesBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingImageId, setRemovingImageId] = useState<string | null>(null);

  const imageIds = extractImageIds(current.content);
  const words = countWords(current.content);
  const readingMinutes = Math.max(1, Math.ceil(words / 220));

  async function togglePin() {
    if (busy) return;

    const pinned = !current.pinned;
    setBusy(true);
    setError(null);
    setCurrent((value) => ({ ...value, pinned }));

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned }),
      });

      if (!response.ok) throw new Error("Could not update the note.");

      setCurrent((await response.json()) as Note);
    } catch (err) {
      setCurrent((value) => ({ ...value, pinned: current.pinned }));
      setError(err instanceof Error ? err.message : "Could not update the note.");
    } finally {
      setBusy(false);
    }
  }

  async function updateProperties(nextTags: string[]) {
    if (busy || propertiesBusy) return;

    const tags = writePropertyTags(nextTags, {});
    const unchanged =
      tags.length === current.tags.length &&
      tags.every((tag, index) => tag === current.tags[index]);
    if (unchanged) return;

    setPropertiesBusy(true);
    setError(null);
    setCurrent((value) => ({ ...value, tags }));

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags }),
      });

      if (!response.ok) throw new Error("Could not update the note properties.");

      setCurrent((await response.json()) as Note);
    } catch (err) {
      setCurrent((value) => ({ ...value, tags: current.tags }));
      setError(
        err instanceof Error ? err.message : "Could not update the note properties.",
      );
    } finally {
      setPropertiesBusy(false);
    }
  }

  function editNote() {
    try {
      localStorage.setItem(
        NOTES_DRAFT_KEY,
        JSON.stringify({
          title: current.title,
          content: current.content,
          tags: visibleTags(current.tags).join(", "),
          propertyTags: writePropertyTags(
            current.tags.filter(isReservedPropertyTag),
            {},
          ),
          notebookId: current.notebookId,
          editingId: current.id,
        }),
      );
    } catch {
      // The note still opens in the editor; only the draft handoff is skipped.
    }

    router.push("/notes");
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(noteToMarkdown(current));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the note to your clipboard.");
    }
  }

  function downloadMarkdown() {
    const used = new Set<string>();
    downloadFile(
      noteToMarkdown(current),
      markdownFileName(current.title, used),
    );
  }

  async function deleteNote() {
    if (
      !window.confirm(
        `Move “${current.title || "Untitled note"}” to trash? You can restore it later.`,
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Could not move the note to trash.");

      router.push("/notes");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not move the note to trash.",
      );
      setBusy(false);
    }
  }

  async function removeImage(id: string) {
    if (removingImageId) return;

    setRemovingImageId(id);
    setError(null);

    try {
      const response = await fetch(`/api/notes/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: stripImageReferences(current.content, id),
        }),
      });

      if (!response.ok) throw new Error("Could not remove the image.");

      setCurrent((await response.json()) as Note);

      const deletion = await fetch(`/api/images/${id}`, { method: "DELETE" });
      if (!deletion.ok) {
        setError("Image reference removed, but the stored file could not be deleted.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the image.");
    } finally {
      setRemovingImageId(null);
    }
  }

  return (
    <main id="main-content" className="notes-paper min-h-dvh">
      <div
        className="mx-auto w-full max-w-4xl px-6 pt-8 pb-24 focus:outline-none"
        tabIndex={-1}
      >
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link href="/notes">
              <ArrowLeftIcon aria-hidden />
              Back to notes
            </Link>
          </Button>

          <div
            role="toolbar"
            aria-label="Note actions"
            className="flex max-w-full items-center gap-2 overflow-x-auto overscroll-contain pb-1 [&>*]:shrink-0 sm:flex-wrap sm:overflow-visible sm:pb-0"
          >
            <ViewSwitcher userId={userId} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void togglePin()}
              disabled={busy}
              aria-pressed={current.pinned}
            >
              <PinIcon aria-hidden />
              {current.pinned ? "Unpin" : "Pin"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={editNote}>
              <PencilIcon aria-hidden />
              Edit
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={notePreviewHref(current.id)}>
                <EyeIcon aria-hidden />
                Preview
              </Link>
            </Button>
            <NoteHistory
              noteId={current.id}
              noteTitle={current.title}
              onRestored={(restored) => {
                setCurrent(restored);
                setError(null);
                router.refresh();
              }}
            />
            <ShareNote
              noteId={current.id}
              noteTitle={current.title}
              initialActive={shareActive}
              initialExpiresAt={shareExpiresAt}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copyMarkdown()}
            >
              {copied ? (
                <CheckIcon aria-hidden />
              ) : (
                <CopyIcon aria-hidden />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={downloadMarkdown}
            >
              <DownloadIcon aria-hidden />
              .md
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void deleteNote()}
              disabled={busy}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2Icon aria-hidden />
              Move to trash
            </Button>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        <article className="surface-shadow rounded-2xl border bg-card/95 p-6 backdrop-blur-sm sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            {notebookName && (
              <Badge variant="outline" className="rounded-full">
                <BookOpenIcon className="size-3" aria-hidden />
                {notebookName}
              </Badge>
            )}
            {current.pinned && (
              <Badge variant="secondary" className="rounded-full">
                <PinIcon className="size-3" aria-hidden />
                Pinned
              </Badge>
            )}
            {visibleTags(current.tags).map((tag) => (
              <Badge key={tag} variant="outline" className="rounded-full">
                #{tag}
              </Badge>
            ))}
          </div>

          <h1 className="mt-5 break-words font-sans text-3xl font-bold tracking-tight sm:text-4xl">
            {current.title}
          </h1>

          <NotePropertiesPanel
            tags={current.tags}
            disabled={busy || propertiesBusy}
            onChange={(next) => void updateProperties(next)}
            className="mt-5"
          />

          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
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
              Created {formatRelativeDate(current.createdAt)}
              <span className="sr-only">
                {" "}
                ({new Date(current.createdAt).toLocaleString()})
              </span>
            </span>
            <span
              className="inline-flex items-center gap-1.5"
              suppressHydrationWarning
              data-note-date=""
            >
              <CalendarIcon className="size-3.5" aria-hidden />
              Updated {formatRelativeDate(current.updatedAt)}
              <span className="sr-only">
                {" "}
                ({new Date(current.updatedAt).toLocaleString()})
              </span>
            </span>
          </div>

          <div className="my-8 h-px bg-border" />

          {current.content.trim() ? (
            <MarkdownPreview
              content={current.content}
              className="max-w-none text-base"
            />
          ) : (
            <p className="text-sm italic text-muted-foreground">No content yet.</p>
          )}
        </article>

        {imageIds.length > 0 && (
          <section
            aria-label="Note images"
            className="surface-shadow mt-5 rounded-2xl border bg-card/80 p-5 backdrop-blur-sm"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ImageIcon className="size-4 text-surface-accent" aria-hidden />
              Images
              <span className="text-xs font-normal text-muted-foreground">
                {imageIds.length}
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              {imageIds.map((id) => (
                <div
                  key={id}
                  className="group relative overflow-hidden rounded-xl border bg-muted"
                >
                  <Image
                    src={imageUrl(id)}
                    alt="Note attachment"
                    width={96}
                    height={96}
                    loading="lazy"
                    unoptimized
                    className="size-24 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => void removeImage(id)}
                    disabled={removingImageId === id}
                    aria-label="Remove image from note"
                    className="touch-remove-control absolute inset-x-0 bottom-0 bg-background/85 py-1 text-[11px] font-medium text-destructive opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none disabled:opacity-100"
                  >
                    {removingImageId === id ? "Removing..." : "Remove"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="mt-5 text-center text-xs text-muted-foreground">
          Use Edit to refine this note in the editor drawer.
        </p>
      </div>
    </main>
  );
}
