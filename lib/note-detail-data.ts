import { Prisma } from "@/generated/prisma/client";
import { extractImageIds, getImageAlt } from "@/lib/images-shared";
import { getNotebooks } from "@/lib/notebook-query";
import {
  extractWikiLinkTitles,
  buildWikiLinkMap,
  wikiLinkKey,
  type WikiLinkMap,
} from "@/lib/wiki-links";
import {
  type NoteDetailLink,
  type NoteDetailPagerScope,
  type NoteDetailReference,
} from "@/lib/note-detail-shared";
import { visibleTags } from "@/lib/note-properties";
import { serializeNote } from "@/lib/notes-query";
import type { Note, Notebook } from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";

const PAGER_LIMIT = 1;
const RELATED_CANDIDATE_LIMIT = 30;
const RELATED_LIMIT = 6;
const BACKLINK_LIMIT = 20;

export type NoteDetailData = {
  note: Note;
  notebooks: Notebook[];
  notebookName: string | null;
  shareActive: boolean;
  shareExpiresAt: string | null;
  previous: NoteDetailLink | null;
  next: NoteDetailLink | null;
  pagerScope: NoteDetailPagerScope;
  related: NoteDetailReference[];
  backlinks: NoteDetailReference[];
  wikiLinks: WikiLinkMap;
};

/**
 * Shared server loader for the full note page and the intercepted side panel.
 * The panel renders its own unavailable state, so callers decide how to handle
 * a missing note instead of calling notFound() from both routes.
 */
export async function loadNoteDetail(
  id: string,
  userId: string,
): Promise<NoteDetailData | null> {
  const [note, notebooks] = await Promise.all([
    prisma.note.findFirst({
      where: { id, userId, deletedAt: null },
      include: { notebook: { select: { name: true } } },
    }),
    getNotebooks(userId),
  ]);

  if (!note) return null;

  const [share, pager, wikiTargets, backlinks, relatedRows] =
    await Promise.all([
      prisma.noteShare.findUnique({
        where: { noteId: id },
        select: { expiresAt: true },
      }),
      loadPager(note.id, note.notebookId, note.updatedAt, userId),
      loadWikiTargets(note.content, userId),
      loadBacklinks(note.id, note.title, userId),
      loadRelatedCandidates(note.id, note.notebookId, note.tags, userId),
    ]);

  const shareActive = Boolean(
    share && (!share.expiresAt || share.expiresAt > new Date()),
  );
  const { notebook, ...noteRow } = note;
  const ownTagKeys = new Set(
    visibleTags(note.tags).map((tag) => tag.toLocaleLowerCase()),
  );

  const related = relatedRows
    .map((row) => {
      const sameNotebook = Boolean(
        note.notebookId && row.notebookId === note.notebookId,
      );
      const sharedTags = visibleTags(row.tags).filter((tag) =>
        ownTagKeys.has(tag.toLocaleLowerCase()),
      ).length;
      const imageIds = extractImageIds(row.content);
      return {
        id: row.id,
        title: row.title,
        reason: (sameNotebook ? "notebook" : "tag") as
          | "notebook"
          | "tag",
        score: (sameNotebook ? 2 : 0) + sharedTags,
        updatedAt: row.updatedAt,
        imageIds,
        imageAlt: getImageAlt(row.content, imageIds[0]),
      };
    })
    .filter((row) => row.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score || b.updatedAt.getTime() - a.updatedAt.getTime(),
    )
    .slice(0, RELATED_LIMIT)
    .map(({ id: noteId, title, reason, imageIds, imageAlt }) => ({
      id: noteId,
      title,
      reason,
      imageIds,
      imageAlt,
    }));

  return {
    note: serializeNote(noteRow),
    notebooks,
    notebookName: notebook?.name ?? null,
    shareActive,
    shareExpiresAt: shareActive ? (share?.expiresAt?.toISOString() ?? null) : null,
    previous: pager.previous,
    next: pager.next,
    pagerScope: note.notebookId ? "notebook" : "all",
    related,
    backlinks,
    wikiLinks: buildWikiLinkMap(wikiTargets),
  };
}

type PagerRow = { id: string; title: string };

async function loadPager(
  noteId: string,
  notebookId: string | null,
  updatedAt: Date,
  userId: string,
): Promise<{ previous: PagerRow | null; next: PagerRow | null }> {
  const scope: Prisma.NoteWhereInput = {
    userId,
    deletedAt: null,
    ...(notebookId ? { notebookId } : {}),
  };
  const select = { id: true, title: true } as const;

  const [previous, next] = await Promise.all([
    prisma.note.findFirst({
      where: {
        ...scope,
        OR: [
          { updatedAt: { gt: updatedAt } },
          { updatedAt, id: { gt: noteId } },
        ],
      },
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      select,
      take: PAGER_LIMIT,
    }),
    prisma.note.findFirst({
      where: {
        ...scope,
        OR: [
          { updatedAt: { lt: updatedAt } },
          { updatedAt, id: { lt: noteId } },
        ],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      select,
      take: PAGER_LIMIT,
    }),
  ]);

  return { previous, next };
}

async function loadWikiTargets(
  content: string,
  userId: string,
): Promise<Array<{ id: string; title: string }>> {
  const titles = extractWikiLinkTitles(content);
  if (titles.length === 0) return [];

  return prisma.note.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: titles.map((title) => ({
        title: { equals: title, mode: "insensitive" as const },
      })),
    },
    select: { id: true, title: true },
    take: titles.length * 2,
  });
}

async function loadBacklinks(
  noteId: string,
  title: string,
  userId: string,
): Promise<NoteDetailReference[]> {
  if (!title.trim()) return [];

  const rows = await prisma.note.findMany({
    where: {
      userId,
      deletedAt: null,
      id: { not: noteId },
      content: { contains: `[[${title}]]`, mode: "insensitive" },
    },
    select: { id: true, title: true, content: true },
    orderBy: { updatedAt: "desc" },
    take: BACKLINK_LIMIT,
  });

  const targetKey = wikiLinkKey(title);
  return rows
    .filter((row) =>
      extractWikiLinkTitles(row.content).some(
        (candidate) => wikiLinkKey(candidate) === targetKey,
      ),
    )
    .map((row) => {
      const imageIds = extractImageIds(row.content);
      return {
        id: row.id,
        title: row.title,
        reason: "backlink" as const,
        imageIds,
        imageAlt: getImageAlt(row.content, imageIds[0]),
      };
    });
}

type RelatedCandidate = {
  id: string;
  title: string;
  content: string;
  notebookId: string | null;
  tags: string[];
  updatedAt: Date;
};

async function loadRelatedCandidates(
  noteId: string,
  notebookId: string | null,
  tags: string[],
  userId: string,
): Promise<RelatedCandidate[]> {
  const clauses: Prisma.NoteWhereInput[] = [];
  if (notebookId) clauses.push({ notebookId });
  const visible = visibleTags(tags).slice(0, 10);
  if (visible.length > 0) clauses.push({ tags: { hasSome: visible } });
  if (clauses.length === 0) return [];

  return prisma.note.findMany({
    where: {
      userId,
      deletedAt: null,
      id: { not: noteId },
      OR: clauses,
    },
    select: {
      id: true,
      title: true,
      content: true,
      notebookId: true,
      tags: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: "desc" },
    take: RELATED_CANDIDATE_LIMIT,
  });
}
