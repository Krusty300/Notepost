import { createHash } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import {
  NOTE_PAGE_SIZE,
  TRASH_PAGE_SIZE,
  UNORGANIZED_NOTEBOOK,
  type Note,
  type NoteSort,
  type NotesPageResponse,
} from "@/lib/notes-shared";
import { isReservedPropertyTag } from "@/lib/note-properties";
import { getNotebooks } from "@/lib/notebook-query";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";

export type NoteRow = Omit<Note, "createdAt" | "updatedAt" | "deletedAt"> & {
  createdAt: Date | string;
  updatedAt: Date | string;
  deletedAt?: Date | string | null;
};

type CursorPayload = {
  v: 1;
  sort: NoteSort;
  id: string;
  filters?: string;
  pinned?: boolean;
  updatedAt?: string;
  createdAt?: string;
  title?: string;
};

type GetNotesPageOptions = {
  userId: string;
  q?: string;
  tag?: string;
  tags?: string;
  notebook?: string;
  pinned?: boolean;
  sort?: NoteSort;
  cursor?: string | null;
  limit?: number;
};

const INVALID_CURSOR = "Invalid cursor";
const NOTE_TAG_INDEX_LIMIT = 1_000;

const orderBy: Record<NoteSort, Prisma.Sql> = {
  pinned: Prisma.sql`"pinned" DESC, "updatedAt" DESC, "id" DESC`,
  updated: Prisma.sql`"updatedAt" DESC, "id" DESC`,
  created: Prisma.sql`"createdAt" DESC, "id" DESC`,
  title: Prisma.sql`"title" ASC, "id" ASC`,
};

function invalidCursor(): Error {
  return new Error(INVALID_CURSOR);
}

function toDateString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function escapeLike(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

function parseTagFilters(value: string, legacyTag: string): string[] {
  return Array.from(
    new Set(
      [legacyTag, ...value.split(",")]
        .map((tag) => tag.trim().replace(/^#+/, "").slice(0, 30))
        .filter(Boolean),
    ),
  ).slice(0, 10);
}

function filterSignature(
  query: string,
  tags: string[],
  pinnedOnly: boolean,
  notebook: string,
) {
  const source = JSON.stringify({
    q: query,
    tags,
    pinned: pinnedOnly,
    notebook,
  });
  return createHash("sha256").update(source).digest("hex").slice(0, 16);
}

export function serializeNote(note: NoteRow): Note {
  const { deletedAt, ...rest } = note;

  return {
    ...rest,
    notebookId: note.notebookId ?? null,
    createdAt: toDateString(note.createdAt),
    updatedAt: toDateString(note.updatedAt),
    ...(deletedAt !== undefined
      ? { deletedAt: deletedAt ? toDateString(deletedAt) : null }
      : {}),
  };
}

function makeCursor(note: NoteRow, sort: NoteSort, filters: string): string {
  const payload: CursorPayload = {
    v: 1,
    sort,
    id: note.id,
    filters,
  };

  if (sort === "pinned") {
    payload.pinned = note.pinned;
    payload.updatedAt = toDateString(note.updatedAt);
  } else if (sort === "updated") {
    payload.updatedAt = toDateString(note.updatedAt);
  } else if (sort === "created") {
    payload.createdAt = toDateString(note.createdAt);
  } else {
    payload.title = note.title;
  }

  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function readCursor(
  raw: string,
  sort: NoteSort,
  filters: string,
): CursorPayload {
  let decoded: unknown;

  try {
    decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }

  if (!decoded || typeof decoded !== "object") {
    throw invalidCursor();
  }

  const payload = decoded as Partial<CursorPayload>;

  if (
    payload.v !== 1 ||
    payload.sort !== sort ||
    typeof payload.id !== "string" ||
    payload.id.length === 0
  ) {
    throw invalidCursor();
  }

  if (payload.filters && payload.filters !== filters) {
    throw invalidCursor();
  }

  if (sort === "pinned") {
    if (typeof payload.pinned !== "boolean" || !isDateString(payload.updatedAt)) {
      throw invalidCursor();
    }
  } else if (sort === "updated") {
    if (!isDateString(payload.updatedAt)) throw invalidCursor();
  } else if (sort === "created") {
    if (!isDateString(payload.createdAt)) throw invalidCursor();
  } else if (typeof payload.title !== "string") {
    throw invalidCursor();
  }

  return payload as CursorPayload;
}

function cursorCondition(sort: NoteSort, cursor: CursorPayload): Prisma.Sql {
  switch (sort) {
    case "pinned":
      return Prisma.sql`
        "pinned" < ${cursor.pinned}
        OR ("pinned" = ${cursor.pinned} AND "updatedAt" < ${new Date(cursor.updatedAt!)})
        OR (
          "pinned" = ${cursor.pinned}
          AND "updatedAt" = ${new Date(cursor.updatedAt!)}
          AND "id" < ${cursor.id}
        )
      `;
    case "updated":
      return Prisma.sql`
        "updatedAt" < ${new Date(cursor.updatedAt!)}
        OR ("updatedAt" = ${new Date(cursor.updatedAt!)} AND "id" < ${cursor.id})
      `;
    case "created":
      return Prisma.sql`
        "createdAt" < ${new Date(cursor.createdAt!)}
        OR ("createdAt" = ${new Date(cursor.createdAt!)} AND "id" < ${cursor.id})
      `;
    case "title":
      return Prisma.sql`
        "title" > ${cursor.title}
        OR ("title" = ${cursor.title} AND "id" > ${cursor.id})
      `;
  }
}

export function isInvalidCursorError(error: unknown): boolean {
  return error instanceof Error && error.message === INVALID_CURSOR;
}

export async function getNoteTags(userId: string): Promise<string[]> {
  const rows = await queryLog("notes.tags", () =>
    prisma.$queryRaw<Array<{ tag: string }>>(Prisma.sql`
      SELECT DISTINCT "t"."tag" AS tag
      FROM "note"
      CROSS JOIN LATERAL unnest("note"."tags") AS "t"("tag")
      WHERE "note"."userId" = ${userId}
        AND "note"."deletedAt" IS NULL
      ORDER BY "t"."tag" ASC
      LIMIT ${NOTE_TAG_INDEX_LIMIT}
    `),
  );

  return rows
    .map((row) => row.tag)
    .filter((tag) => Boolean(tag) && !isReservedPropertyTag(tag));
}

export async function getTrashedNotes(
  userId: string,
  limit = TRASH_PAGE_SIZE,
): Promise<Note[]> {
  const pageSize = Math.min(Math.max(Math.trunc(limit), 1), TRASH_PAGE_SIZE);
  const rows = await queryLog("notes.trash.page", () =>
    prisma.note.findMany({
      where: { userId, deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
      take: pageSize,
    }),
  );

  return rows.map(serializeNote);
}

export async function getNotesPage({
  userId,
  q = "",
  tag = "",
  tags = "",
  notebook = "",
  pinned = false,
  sort = "pinned",
  cursor = null,
  limit = NOTE_PAGE_SIZE,
}: GetNotesPageOptions): Promise<NotesPageResponse> {
  const query = q.trim().slice(0, 100);
  const tagFilters = parseTagFilters(tags, tag);
  const pinnedOnly = Boolean(pinned);
  const requestedLimit = Number.isFinite(limit) ? Math.trunc(limit) : NOTE_PAGE_SIZE;
  const pageSize = Math.min(Math.max(requestedLimit, 1), 50);

  let notebookFilter = "";
  const requestedNotebook = notebook.trim();

  if (requestedNotebook && requestedNotebook !== UNORGANIZED_NOTEBOOK) {
    const owned = await prisma.notebook.findFirst({
      where: { id: requestedNotebook, userId },
      select: { id: true },
    });

    if (!owned) {
      const [availableTags, notebooks] = await Promise.all([
        getNoteTags(userId),
        getNotebooks(userId),
      ]);
      return { notes: [], nextCursor: null, tags: availableTags, notebooks };
    }

    notebookFilter = owned.id;
  } else if (requestedNotebook === UNORGANIZED_NOTEBOOK) {
    notebookFilter = UNORGANIZED_NOTEBOOK;
  }

  const filters = filterSignature(
    query,
    tagFilters,
    pinnedOnly,
    notebookFilter,
  );
  const decodedCursor = cursor ? readCursor(cursor, sort, filters) : null;

  let where = Prisma.sql`"userId" = ${userId} AND "deletedAt" IS NULL`;

  if (query) {
    const pattern = `%${escapeLike(query)}%`;
    where = Prisma.sql`${where} AND (
      "title" ILIKE ${pattern}
      OR "content" ILIKE ${pattern}
      OR EXISTS (
        SELECT 1
        FROM unnest("tags") AS "t"("tag")
        WHERE "t"."tag" ILIKE ${pattern}
      )
    )`;
  }

  if (tagFilters.length > 0) {
    where = Prisma.sql`${where} AND (${Prisma.join(
      tagFilters.map((item) => Prisma.sql`${item} = ANY("tags")`),
      " AND ",
    )})`;
  }

  if (pinnedOnly) {
    where = Prisma.sql`${where} AND "pinned" = TRUE`;
  }

  if (notebookFilter === UNORGANIZED_NOTEBOOK) {
    where = Prisma.sql`${where} AND "notebookId" IS NULL`;
  } else if (notebookFilter) {
    where = Prisma.sql`${where} AND "notebookId" = ${notebookFilter}`;
  }

  if (decodedCursor) {
    where = Prisma.sql`${where} AND (${cursorCondition(sort, decodedCursor)})`;
  }

  const [rows, availableTags, notebooks] = await Promise.all([
    queryLog("notes.page", () =>
      prisma.$queryRaw<NoteRow[]>(Prisma.sql`
        SELECT
          "id", "title", "content", "tags", "pinned", "notebookId",
          "createdAt", "updatedAt"
        FROM "note"
        WHERE ${where}
        ORDER BY ${orderBy[sort]}
        LIMIT ${pageSize + 1}
      `),
    ),
    getNoteTags(userId),
    getNotebooks(userId),
  ]);

  const hasMore = rows.length > pageSize;
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows;
  const notes = pageRows.map(serializeNote);
  const nextCursor =
    hasMore && pageRows.length > 0
      ? makeCursor(pageRows[pageRows.length - 1], sort, filters)
      : null;

  return { notes, nextCursor, tags: availableTags, notebooks };
}

export { INVALID_CURSOR };
