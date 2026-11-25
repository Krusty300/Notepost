"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2Icon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  StickyNoteIcon,
  TagsIcon,
  XIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type DemoNote = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
};

const initialNotes: DemoNote[] = [
  {
    id: "weekend",
    title: "Weekend ideas",
    body: "Sketch the landing page, then write the copy while it is fresh.",
    tags: ["ideas", "design"],
    pinned: true,
  },
  {
    id: "reading",
    title: "Reading list",
    body: "Three articles on local-first apps and one on typography.",
    tags: ["reading"],
    pinned: false,
  },
  {
    id: "notes-on-notes",
    title: "Notes on notes",
    body: "A thought is easier to keep when it has somewhere quiet to land.",
    tags: ["personal", "writing"],
    pinned: false,
  },
];

export function NotesMock() {
  const [notes, setNotes] = useState(initialNotes);
  const [activeId, setActiveId] = useState(initialNotes[0].id);
  const [search, setSearch] = useState("");
  const [tagDraft, setTagDraft] = useState("");

  const visibleNotes = useMemo(() => {
    const query = search.trim().toLowerCase();

    return notes
      .filter((note) => {
        if (!query) return true;
        return [note.title, note.body, ...note.tags]
          .join(" ")
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [notes, search]);

  function updateNote(id: string, patch: Partial<DemoNote>) {
    setNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, ...patch } : note)),
    );
  }

  function togglePin(id: string) {
    setNotes((current) =>
      current.map((note) =>
        note.id === id ? { ...note, pinned: !note.pinned } : note,
      ),
    );
  }

  function addTag(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const tag = tagDraft.trim().replace(/^#/, "").toLowerCase();
    if (!tag) return;

    setNotes((current) =>
      current.map((note) =>
        note.id === activeId
          ? {
              ...note,
              tags: Array.from(new Set([...note.tags, tag])).slice(0, 10),
            }
          : note,
      ),
    );
    setTagDraft("");
  }

  function removeTag(tag: string) {
    setNotes((current) =>
      current.map((note) =>
        note.id === activeId
          ? { ...note, tags: note.tags.filter((item) => item !== tag) }
          : note,
      ),
    );
  }

  return (
    <div className="relative mx-auto mt-16 w-full max-w-4xl px-2">
      <div className="overflow-hidden rounded-2xl border bg-card/80 text-left shadow-2xl shadow-surface-accent/10">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="size-2.5 rounded-full bg-rose-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-3 truncate text-xs text-muted-foreground">
            Notes — your desk
          </span>
          <span className="ml-auto hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <SparklesIcon className="size-3.5" />
            Live demo
          </span>
        </div>

        <div className="notes-paper grid gap-3 p-4 sm:grid-cols-3 sm:p-6">
          {visibleNotes.length === 0 ? (
            <p className="col-span-full rounded-xl border border-dashed px-4 py-10 text-center text-xs text-muted-foreground">
              No demo notes match “{search}”.
            </p>
          ) : (
            visibleNotes.map((note) => {
              const active = note.id === activeId;

              return (
                <Card
                  key={note.id}
                  className={cn(
                    "gap-2 rounded-xl border bg-card/90 p-4 py-4",
                    active && "border-surface-accent/50 ring-2 ring-surface-accent/20",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <StickyNoteIcon className="size-4 shrink-0 text-surface-accent" />
                      {active ? (
                        <input
                          aria-label="Demo note title"
                          value={note.title}
                          onChange={(event) =>
                            updateNote(note.id, { title: event.target.value })
                          }
                          className="w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold outline-none placeholder:text-muted-foreground/60"
                          placeholder="Untitled note"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveId(note.id)}
                          className="truncate text-sm font-semibold transition-colors hover:text-foreground"
                        >
                          {note.title || "Untitled note"}
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePin(note.id)}
                      aria-label={note.pinned ? "Unpin demo note" : "Pin demo note"}
                      aria-pressed={note.pinned}
                      title={note.pinned ? "Unpin demo note" : "Pin demo note"}
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-md border transition-colors",
                        note.pinned
                          ? "border-surface-accent/40 bg-surface-accent/10 text-surface-accent"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <PinIcon className="size-3" />
                    </button>
                  </div>

                  {active ? (
                    <textarea
                      aria-label="Demo note content"
                      value={note.body}
                      onChange={(event) =>
                        updateNote(note.id, { body: event.target.value })
                      }
                      rows={3}
                      className="mt-1 w-full resize-none border-0 bg-transparent p-0 text-xs leading-relaxed text-muted-foreground outline-none placeholder:text-muted-foreground/60"
                      placeholder="Write something..."
                    />
                  ) : (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {note.body || "No content"}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
                    {note.tags.map((tag) => (
                      <Badge key={tag} variant="outline" className="px-1.5 py-0 text-[10px]">
                        {active ? (
                          <button
                            type="button"
                            onClick={() => removeTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="flex items-center gap-1"
                          >
                            {tag}
                            <XIcon className="size-2.5" />
                          </button>
                        ) : (
                          tag
                        )}
                      </Badge>
                    ))}
                  </div>

                  {active && (
                    <form onSubmit={addTag} className="mt-2 flex items-center gap-1.5">
                      <input
                        aria-label="Add a demo tag"
                        value={tagDraft}
                        onChange={(event) => setTagDraft(event.target.value)}
                        onFocus={() => setActiveId(note.id)}
                        placeholder="add tag"
                        className="min-w-0 flex-1 rounded-md border bg-background/60 px-2 py-1 text-[11px] outline-none focus-visible:border-surface-accent focus-visible:ring-2 focus-visible:ring-surface-accent/20"
                      />
                      <button
                        type="submit"
                        aria-label="Add tag"
                        className="grid size-6 shrink-0 place-items-center rounded-md border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <PlusIcon className="size-3" />
                      </button>
                    </form>
                  )}
                </Card>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3.5">
          <div className="flex min-w-48 flex-1 items-center gap-2 rounded-md border bg-background/60 px-3 py-1.5 text-xs text-muted-foreground">
            <SearchIcon className="size-3.5" />
            <input
              aria-label="Search demo notes"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes, tags, or a half-remembered line..."
              className="w-full bg-transparent outline-none placeholder:text-muted-foreground/70"
            />
          </div>
          <Separator orientation="vertical" className="hidden h-6 sm:block" />
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1" aria-live="polite">
              <TagsIcon className="size-3.5 text-surface-accent" />
              {visibleNotes.length} notes
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              <SparklesIcon className="size-3.5 text-surface-accent" />
              Nothing is saved
            </span>
          </div>
        </div>
      </div>

      <div className="absolute -right-1 -top-5 flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs text-muted-foreground shadow-lg sm:-right-3">
        <CheckCircle2Icon className="size-3.5 text-emerald-500" />
        Try it — no signup
      </div>
    </div>
  );
}
