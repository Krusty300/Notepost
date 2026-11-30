/** Completion history and streak stats for tasks and recurring reminders. */

import type { Prisma } from "@/generated/prisma/client";

import {
  hasCompletionMarker,
  readNoteProperties,
} from "@/lib/note-properties";
import { prisma } from "@/lib/prisma";
import { computeTaskStats, type TaskStats } from "@/lib/task-stats-core";

export { computeTaskStats, type TaskStats } from "@/lib/task-stats-core";

type CompletionWriter = Pick<Prisma.TransactionClient, "taskCompletion">;

/** Records a completion when a PATCH transitions a task/reminder into done. */
export async function recordTaskCompletion(
  tx: CompletionWriter,
  input: {
    userId: string;
    noteId: string;
    tagsBefore: string[];
    tagsAfter: string[];
  },
) {
  const before = readNoteProperties(input.tagsBefore);
  const after = readNoteProperties(input.tagsAfter);

  if (after.kind === "note" || !hasCompletionMarker(after)) return;

  const completedAgain =
    before.completedAt !== after.completedAt ||
    (before.status !== "done" && after.status === "done");
  if (hasCompletionMarker(before) && !completedAgain) return;

  const completedAt = after.completedAt
    ? new Date(after.completedAt)
    : new Date();

  await tx.taskCompletion.create({
    data: {
      userId: input.userId,
      noteId: input.noteId,
      completedAt: Number.isFinite(completedAt.getTime())
        ? completedAt
        : new Date(),
      recurring: Boolean(after.recurrence),
    },
  });
}

/** Aggregates completion history into the values shown in the UI. */
export async function getTaskStats(
  userId: string,
  noteId: string,
): Promise<TaskStats> {
  const rows = await prisma.taskCompletion.findMany({
    where: { userId, noteId },
    orderBy: { completedAt: "asc" },
    select: { completedAt: true },
  });

  return computeTaskStats(rows.map((row) => row.completedAt));
}
