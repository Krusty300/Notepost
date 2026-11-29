import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { isReservedPropertyTag } from "@/lib/note-properties";
import {
  TAG_COLORS,
  type Tag,
  type TagColor,
} from "@/lib/notes-shared";
import { prisma } from "@/lib/prisma";
import { queryLog } from "@/lib/query-timing";
import { createRevision } from "@/lib/revisions";
import {
  MAX_TAG_LENGTH,
  applyTagEdit,
  normalizeTagValue,
  tagKey,
} from "@/lib/tag-manager";

type TagClient = Prisma.TransactionClient | typeof prisma;

const TAG_SYNC_BATCH_SIZE = 500;
const TAG_SYNC_LIMIT = 1_000;

type TagRow = {
  id: string;
  name: string;
  nameKey: string;
  color: string | null;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  noteCount: number | bigint;
};

export class TagNotFoundError extends Error {
  constructor() {
    super("Tag not found");
  }
}

export class DuplicateTagError extends Error {
  constructor() {
    super("A tag with that name already exists.");
  }
}

export class ReservedTagError extends Error {
  constructor() {
    super("Reserved note properties cannot be managed as tags.");
  }
}

export class MergeTargetNotFoundError extends Error {
  constructor() {
    super("Merge into a tag that already exists.");
  }
}

export type TagPatch = {
  name?: string;
  color?: TagColor | null;
  description?: string | null;
};

/** Only ordinary tags belong in the directory; `type/*` and friends do not. */
export function ordinaryTagValues(tags: Iterable<string>): Map<string, string> {
  const result = new Map<string, string>();

  for (const raw of tags) {
    const name = normalizeTagValue(raw);
    const key = tagKey(name);

    if (!key || name.length > MAX_TAG_LENGTH || isReservedPropertyTag(name)) {
      continue;
    }
    if (!result.has(key)) result.set(key, name);
  }

  return result;
}

function normalizeColor(color: TagColor | null | undefined): string | null {
  if (!color || color === "none") return null;
  return (TAG_COLORS as readonly string[]).includes(color) ? color : null;
}

function serializeTag(row: TagRow): Tag {
  const color =
    row.color && (TAG_COLORS as readonly string[]).includes(row.color)
      ? (row.color as TagColor)
      : null;

  return {
    id: row.id,
    name: row.name,
    nameKey: row.nameKey,
    color,
    description: row.description,
    noteCount: Number(row.noteCount),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Ensures every ordinary tag used by notes has a directory row. */
export async function syncTagDirectory(
  client: TagClient,
  userId: string,
  tags: Iterable<string>,
) {
  const values = Array.from(ordinaryTagValues(tags), ([nameKey, name]) => ({
    id: randomUUID(),
    userId,
    name,
    nameKey,
  }));

  if (values.length === 0) return;

  for (let index = 0; index < values.length; index += TAG_SYNC_BATCH_SIZE) {
    await client.tag.createMany({
      data: values.slice(index, index + TAG_SYNC_BATCH_SIZE),
      skipDuplicates: true,
    });
  }
}

async function syncAllTags(userId: string) {
  // Derive the tag names in SQL instead of loading every note into memory.
  // The directory is a cache for tag metadata, so a bounded sync keeps a very
  // large archive from blocking the tags page.
  const rows = await queryLog("tags.sync", () =>
    prisma.$queryRaw<Array<{ tag: string }>>(Prisma.sql`
      SELECT DISTINCT "t"."tag" AS "tag"
      FROM "note"
      CROSS JOIN LATERAL unnest("note"."tags") AS "t"("tag")
      WHERE "note"."userId" = ${userId}
      ORDER BY "t"."tag" ASC
      LIMIT ${TAG_SYNC_LIMIT}
    `),
  );

  await syncTagDirectory(
    prisma,
    userId,
    rows.map((row) => row.tag),
  );
}

export async function getTags(
  userId: string,
  options: { sync?: boolean } = {},
): Promise<Tag[]> {
  // Notes can gain tags through imports, restores, or older clients. Keeping
  // the directory in sync here makes every listed tag safely manageable.
  // Mutations already update the directory, so their responses can skip the
  // redundant full rescan.
  if (options.sync !== false) await syncAllTags(userId);

  const rows = await queryLog("tags.list", () =>
    prisma.$queryRaw<TagRow[]>(Prisma.sql`
      SELECT
        "tag"."id",
        "tag"."name",
        "tag"."nameKey",
        "tag"."color",
        "tag"."description",
        "tag"."createdAt",
        "tag"."updatedAt",
        COUNT("note"."id")::int AS "noteCount"
      FROM "tag"
      LEFT JOIN "note"
        ON "note"."userId" = "tag"."userId"
        AND "note"."deletedAt" IS NULL
        AND EXISTS (
          SELECT 1
          FROM unnest("note"."tags") AS "entry"("tag")
          WHERE lower("entry"."tag") = "tag"."nameKey"
        )
      WHERE "tag"."userId" = ${userId}
      GROUP BY "tag"."id"
      ORDER BY lower("tag"."name") ASC, "tag"."name" ASC
    `),
  );

  return rows.map(serializeTag);
}

async function findOwnedTag(client: TagClient, userId: string, id: string) {
  const tag = await client.tag.findFirst({ where: { id, userId } });
  if (!tag) throw new TagNotFoundError();
  return tag;
}

type RewriteStats = {
  updated: number;
  activeUpdated: number;
  trashedUpdated: number;
};

/** Rewrites one tag on every note that uses it, preserving revisions. */
async function rewriteNotes(
  client: Prisma.TransactionClient,
  userId: string,
  source: string,
  target: string | null,
): Promise<RewriteStats> {
  const notes = await client.note.findMany({ where: { userId } });
  const stats: RewriteStats = {
    updated: 0,
    activeUpdated: 0,
    trashedUpdated: 0,
  };

  for (const note of notes) {
    const nextTags =
      target === null
        ? note.tags.filter((tag) => tagKey(tag) !== tagKey(source))
        : applyTagEdit(note.tags, source, target);

    if (JSON.stringify(nextTags) === JSON.stringify(note.tags)) continue;

    await createRevision(client, note);
    await client.note.update({ where: { id: note.id }, data: { tags: nextTags } });
    stats.updated += 1;
    if (note.deletedAt) stats.trashedUpdated += 1;
    else stats.activeUpdated += 1;
  }

  return stats;
}

export async function createTag(
  userId: string,
  input: { name: string; color?: TagColor; description?: string },
): Promise<Tag> {
  const name = normalizeTagValue(input.name);
  const nameKey = tagKey(name);

  if (!name || name.length > MAX_TAG_LENGTH || isReservedPropertyTag(name)) {
    throw new ReservedTagError();
  }

  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.tag.findFirst({
      where: { userId, nameKey },
      select: { id: true },
    });
    if (duplicate) throw new DuplicateTagError();

    const created = await tx.tag.create({
      data: {
        userId,
        name,
        nameKey,
        color: normalizeColor(input.color),
        description: input.description || null,
      },
    });

    return serializeTag({ ...created, noteCount: 0 });
  });
}

export async function updateTag(
  userId: string,
  id: string,
  patch: TagPatch,
): Promise<{ tag: Tag; stats: RewriteStats; tags: Tag[] }> {
  const stats: RewriteStats = {
    updated: 0,
    activeUpdated: 0,
    trashedUpdated: 0,
  };

  await prisma.$transaction(async (tx) => {
    const existing = await findOwnedTag(tx, userId, id);
    const nextName =
      patch.name === undefined ? undefined : normalizeTagValue(patch.name);
    const nextKey = nextName === undefined ? undefined : tagKey(nextName);

    if (
      nextName !== undefined &&
      (!nextName || nextName.length > MAX_TAG_LENGTH || isReservedPropertyTag(nextName))
    ) {
      throw new ReservedTagError();
    }

    if (nextKey !== undefined && nextKey !== existing.nameKey) {
      const duplicate = await tx.tag.findFirst({
        where: { userId, nameKey: nextKey, id: { not: id } },
        select: { id: true },
      });
      if (duplicate) throw new DuplicateTagError();
    }

    if (nextName !== undefined && nextName !== existing.name) {
      Object.assign(
        stats,
        await rewriteNotes(tx, userId, existing.name, nextName),
      );
    }

    await tx.tag.update({
      where: { id },
      data: {
        ...(nextName === undefined ? {} : { name: nextName }),
        ...(nextKey === undefined ? {} : { nameKey: nextKey }),
        ...(patch.color === undefined ? {} : { color: normalizeColor(patch.color) }),
        ...(patch.description === undefined
          ? {}
          : { description: patch.description?.trim() || null }),
      },
    });
  });

  const tags = await getTags(userId, { sync: false });
  const tag = tags.find((item) => item.id === id);
  if (!tag) throw new TagNotFoundError();
  return { tag, stats, tags };
}

export async function deleteTag(
  userId: string,
  id: string,
): Promise<{ stats: RewriteStats; tags: Tag[] }> {
  let stats: RewriteStats = {
    updated: 0,
    activeUpdated: 0,
    trashedUpdated: 0,
  };

  await prisma.$transaction(async (tx) => {
    const existing = await findOwnedTag(tx, userId, id);
    stats = await rewriteNotes(tx, userId, existing.name, null);
    await tx.tag.delete({ where: { id } });
  });

  return { stats, tags: await getTags(userId, { sync: false }) };
}

export async function mergeTags(
  userId: string,
  sourceId: string,
  targetId: string,
): Promise<{ stats: RewriteStats; tags: Tag[] }> {
  if (sourceId === targetId) throw new DuplicateTagError();

  let stats: RewriteStats = {
    updated: 0,
    activeUpdated: 0,
    trashedUpdated: 0,
  };

  await prisma.$transaction(async (tx) => {
    const [source, target] = await Promise.all([
      findOwnedTag(tx, userId, sourceId),
      findOwnedTag(tx, userId, targetId),
    ]);

    if (source.nameKey === target.nameKey) {
      throw new DuplicateTagError();
    }

    stats = await rewriteNotes(tx, userId, source.name, target.name);
    await tx.tag.delete({ where: { id: source.id } });
  });

  return { stats, tags: await getTags(userId, { sync: false }) };
}

/**
 * Compatibility path for the older name-based tag editor. It keeps the
 * existing `/api/notes/tags` contract while sharing all mutation logic with
 * the new management pages.
 */
export async function editTagByName(
  userId: string,
  mode: "rename" | "merge",
  source: string,
  target: string,
): Promise<RewriteStats> {
  const sourceKey = tagKey(source);
  const available = await getTags(userId);
  const sourceTag = available.find((tag) => tag.nameKey === sourceKey);
  if (!sourceTag) throw new TagNotFoundError();

  if (mode === "rename") {
    return (await updateTag(userId, sourceTag.id, { name: target })).stats;
  }

  const targetTag = available.find((tag) => tag.nameKey === tagKey(target));
  if (!targetTag || targetTag.id === sourceTag.id) {
    throw new MergeTargetNotFoundError();
  }

  return (await mergeTags(userId, sourceTag.id, targetTag.id)).stats;
}

export async function getTagNames(userId: string): Promise<string[]> {
  const tags = await prisma.tag.findMany({
    where: { userId },
    select: { name: true },
    orderBy: [{ name: "asc" }],
  });

  return tags.map((tag) => tag.name);
}
