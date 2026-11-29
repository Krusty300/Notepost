import { Prisma } from "@/generated/prisma/client";
import {
  MAX_NOTEBOOKS,
  MAX_NOTEBOOK_NAME_LENGTH,
  normalizeNotebookName,
  type Notebook,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";

type NotebookRow = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  noteCount: number | bigint;
};

export class NotebookNotFoundError extends Error {
  constructor() {
    super("Notebook not found");
  }
}

export class NotebookLimitError extends Error {
  constructor() {
    super(`You can create at most ${MAX_NOTEBOOKS} notebooks.`);
  }
}

export class DuplicateNotebookError extends Error {
  constructor() {
    super("A notebook with that name already exists.");
  }
}

function toIso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isDuplicateNotebookError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export function serializeNotebook(row: NotebookRow): Notebook {
  return {
    id: row.id,
    name: row.name,
    noteCount: Number(row.noteCount),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

export async function getNotebooks(userId: string): Promise<Notebook[]> {
  const rows = await queryLog("notebooks.list", () =>
    prisma.$queryRaw<NotebookRow[]>(Prisma.sql`
      SELECT
        "notebook"."id",
        "notebook"."name",
        "notebook"."createdAt",
        "notebook"."updatedAt",
        COUNT("note"."id")::int AS "noteCount"
      FROM "notebook"
      LEFT JOIN "note"
        ON "note"."notebookId" = "notebook"."id"
        AND "note"."userId" = "notebook"."userId"
        AND "note"."deletedAt" IS NULL
      WHERE "notebook"."userId" = ${userId}
      GROUP BY "notebook"."id"
      ORDER BY LOWER("notebook"."name") ASC, "notebook"."name" ASC
    `),
  );

  return rows.map(serializeNotebook);
}

export async function resolveNotebookId(
  userId: string,
  notebookId: string | null | undefined,
): Promise<string | null> {
  if (notebookId === null || notebookId === undefined) return null;

  const notebook = await prisma.notebook.findFirst({
    where: { id: notebookId, userId },
    select: { id: true },
  });

  if (!notebook) throw new NotebookNotFoundError();
  return notebook.id;
}

export async function createNotebook(userId: string, rawName: string) {
  const name = normalizeNotebookName(rawName);

  if (!name || name.length > MAX_NOTEBOOK_NAME_LENGTH) {
    throw new Error("Notebook name is invalid.");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const [count, duplicate] = await Promise.all([
        tx.notebook.count({ where: { userId } }),
        tx.notebook.findFirst({
          where: { userId, name: { equals: name, mode: "insensitive" } },
          select: { id: true },
        }),
      ]);

      if (count >= MAX_NOTEBOOKS) throw new NotebookLimitError();
      if (duplicate) throw new DuplicateNotebookError();

      const created = await tx.notebook.create({
        data: { userId, name },
      });

      return serializeNotebook({ ...created, noteCount: 0 });
    });
  } catch (error) {
    // A concurrent request can win the case-insensitive unique index.
    if (isDuplicateNotebookError(error)) throw new DuplicateNotebookError();
    throw error;
  }
}

export async function renameNotebook(
  userId: string,
  id: string,
  rawName: string,
) {
  const name = normalizeNotebookName(rawName);

  if (!name || name.length > MAX_NOTEBOOK_NAME_LENGTH) {
    throw new Error("Notebook name is invalid.");
  }

  try {
    await prisma.$transaction(async (tx) => {
      const duplicate = await tx.notebook.findFirst({
        where: {
          userId,
          id: { not: id },
          name: { equals: name, mode: "insensitive" },
        },
        select: { id: true },
      });

      if (duplicate) throw new DuplicateNotebookError();

      const result = await tx.notebook.updateMany({
        where: { id, userId },
        data: { name },
      });

      if (result.count === 0) throw new NotebookNotFoundError();
    });
  } catch (error) {
    if (isDuplicateNotebookError(error)) throw new DuplicateNotebookError();
    throw error;
  }

  // Read after the transaction commits so the response includes the new name.
  const updated = await getNotebooks(userId);
  return updated.find((notebook) => notebook.id === id) ?? null;
}

export async function deleteNotebook(userId: string, id: string) {
  const result = await prisma.notebook.deleteMany({ where: { id, userId } });
  return result.count > 0;
}

/**
 * Re-create imported notebooks by name and return a lookup from normalized
 * notebook name to this account's notebook ID. Names already present are
 * reused, so restoring a backup never creates duplicate folders.
 */
export async function ensureNotebooks(
  userId: string,
  names: Iterable<string | null | undefined>,
): Promise<Map<string, string>> {
  const requested = new Map<string, string>();

  for (const value of names) {
    if (!value) continue;
    const name = normalizeNotebookName(value);

    if (!name || name.length > MAX_NOTEBOOK_NAME_LENGTH) continue;

    const key = name.toLocaleLowerCase();
    if (!requested.has(key)) requested.set(key, name);
  }

  if (requested.size === 0) return new Map();

  return prisma.$transaction(async (tx) => {
    const existing = await tx.notebook.findMany({
      where: { userId },
      select: { id: true, name: true },
    });
    const byKey = new Map(
      existing.map((notebook) => [notebook.name.toLocaleLowerCase(), notebook.id]),
    );
    let total = existing.length;

    for (const [key, name] of requested) {
      const found = byKey.get(key);
      if (found) continue;

      if (total >= MAX_NOTEBOOKS) break;

      try {
        const created = await tx.notebook.create({ data: { userId, name } });
        byKey.set(key, created.id);
        total += 1;
      } catch (error) {
        if (!isDuplicateNotebookError(error)) throw error;
        const existing = await tx.notebook.findFirst({
          where: { userId, name: { equals: name, mode: "insensitive" } },
          select: { id: true },
        });
        if (!existing) throw error;
        byKey.set(key, existing.id);
      }
    }

    const resolved = new Map<string, string>();
    for (const key of requested.keys()) {
      const id = byKey.get(key);
      if (id) resolved.set(key, id);
    }

    return resolved;
  });
}

export function notebookLookupKey(name: string) {
  return normalizeNotebookName(name).toLocaleLowerCase();
}
