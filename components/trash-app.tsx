"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  InboxIcon,
  LoaderCircleIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";

import { TaskPropertyBadges } from "@/components/task-property-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ViewSwitcher } from "@/components/view-switcher";
import { visibleTags } from "@/lib/note-properties";
import {
  formatExactDate,
  formatRelativeDate,
  type Note,
} from "@/lib/notes-shared";
import { cn } from "@/lib/utils";

type TrashAppProps = {
  userId: string;
  notes: Note[];
};

export function TrashApp({ userId, notes: initialNotes }: TrashAppProps) {
  const [notes, setNotes] = useState(initialNotes);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function restore(note: Note) {
    if (busyId || emptying) return;
    setBusyId(note.id);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/notes/trash/${note.id}`, {
        method: "POST",
      });

      if (!response.ok) throw new Error("Could not restore that note.");

      setNotes((current) => current.filter((item) => item.id !== note.id));
      setMessage(`Restored “${note.title || "Untitled note"}”.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore that note.");
    } finally {
      setBusyId(null);
    }
  }

  async function destroy(note: Note) {
    if (busyId || emptying) return;
    if (
      !window.confirm(
        `Permanently delete “${note.title || "Untitled note"}”? This cannot be undone.`,
      )
    ) {
      return;
    }

    setBusyId(note.id);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/notes/trash/${note.id}`, {
        method: "DELETE",
      });

      if (!response.ok) throw new Error("Could not delete that note.");

      setNotes((current) => current.filter((item) => item.id !== note.id));
      setMessage("Note deleted forever.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete that note.");
    } finally {
      setBusyId(null);
    }
  }

  async function emptyTrash() {
    if (emptying || busyId || notes.length === 0) return;
    if (
      !window.confirm(
        `Permanently delete all ${notes.length} note${notes.length === 1 ? "" : "s"} in trash? This cannot be undone.`,
      )
    ) {
      return;
    }

    setEmptying(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/notes/trash", { method: "DELETE" });

      if (!response.ok) throw new Error("Could not empty the trash.");

      setNotes([]);
      setMessage("Trash emptied.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not empty the trash.");
    } finally {
      setEmptying(false);
    }
  }

  return (
    <main id="main-content" className="notes-paper min-h-dvh">
      <div className="mx-auto w-full max-w-4xl px-6 pt-8 pb-24 focus:outline-none" tabIndex={-1}>
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <Button asChild variant="ghost" size="sm" className="-ml-3 mb-3">
              <Link href="/notes">
                <ArrowLeftIcon aria-hidden />
                Back to notes
              </Link>
            </Button>
            <h1 className="font-sans text-2xl font-bold tracking-tight">Trash</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Notes stay here until you delete them forever. Their images stay
              available while they are in the trash.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ViewSwitcher userId={userId} />
            {notes.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void emptyTrash()}
                disabled={emptying || busyId !== null}
                className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive sm:min-h-0"
              >
                {emptying ? (
                  <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Trash2Icon aria-hidden />
                )}
                Empty trash
              </Button>
            )}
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
        {message && (
          <p
            role="status"
            aria-live="polite"
            className="mb-4 rounded-lg border bg-card px-4 py-3 text-sm"
          >
            {message}
          </p>
        )}

        <p className="mb-4 text-xs text-muted-foreground" role="status">
          {notes.length} note{notes.length === 1 ? "" : "s"} in trash
        </p>

        {notes.length === 0 ? (
          <div className="rounded-2xl border border-dashed px-6 py-14 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-surface-accent/10 text-surface-accent">
              <InboxIcon className="size-5" aria-hidden />
            </div>
            <p className="mt-4 font-medium">Nothing in the trash</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Deleted notes will appear here until you restore or delete them
              forever.
            </p>
            <Button asChild variant="outline" className="mt-5">
              <Link href="/notes">Back to notes</Link>
            </Button>
          </div>
        ) : (
          <ul className="space-y-3">
            {notes.map((note) => {
              const busy = busyId === note.id;
              const displayTags = visibleTags(note.tags);

              return (
                <li key={note.id}>
                  <Card className="surface-shadow gap-0 rounded-2xl border bg-card/90 py-0">
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-sans font-semibold">
                          {note.title || "Untitled note"}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span suppressHydrationWarning data-note-date="">
                            Deleted {formatRelativeDate(note.deletedAt ?? note.updatedAt)}
                            {note.deletedAt && (
                              <span className="sr-only">
                                {" "}
                                ({formatExactDate(note.deletedAt)})
                              </span>
                            )}
                          </span>
                          <TaskPropertyBadges tags={note.tags} max={2} />
                          {displayTags.slice(0, 3).map((tag) => (
                            <Badge
                              key={tag}
                              variant="secondary"
                              className="rounded-full text-[11px]"
                            >
                              #{tag}
                            </Badge>
                          ))}
                          {displayTags.length > 3 && (
                            <span>+{displayTags.length - 3}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void restore(note)}
                          disabled={busy || emptying}
                        >
                          {busy ? (
                            <LoaderCircleIcon
                              className="size-4 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <RotateCcwIcon aria-hidden />
                          )}
                          Restore
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void destroy(note)}
                          disabled={busy || emptying}
                          className={cn(
                            "text-destructive hover:bg-destructive/10 hover:text-destructive",
                          )}
                        >
                          <Trash2Icon aria-hidden />
                          Delete forever
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
