import { NextResponse } from "next/server";

import { cronGuard, CRON_HEADERS } from "@/lib/cron-auth";
import { deliverReminder, reminderChannels } from "@/lib/reminder-delivery";
import {
  currentOccurrence,
  occurrenceKey,
} from "@/lib/reminder-scheduling";
import {
  isScheduleComplete,
  readNoteProperties,
} from "@/lib/note-properties";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 100;
const LOOKBACK_MINUTES = 10;
const MAX_ATTEMPTS = 3;

async function runScheduledReminders(request: Request) {
  const blocked = cronGuard(request, "Scheduled reminders");
  if (blocked) return blocked;

  const channels = reminderChannels();
  const now = new Date();
  let processed = 0;
  let due = 0;
  let sent = 0;
  let retried = 0;
  let skipped = 0;
  let failed = 0;
  const failures: Array<{ noteId: string; channel: string; error: string }> = [];
  let cursor: string | undefined;

  for (;;) {
    const batch = await prisma.note.findMany({
      where: {
        deletedAt: null,
        OR: [
          { tags: { has: "type/task" } },
          { tags: { has: "type/reminder" } },
        ],
      },
      select: {
        id: true,
        title: true,
        content: true,
        tags: true,
        userId: true,
        user: { select: { email: true } },
      },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      cursor: cursor ? { id: cursor } : undefined,
      skip: cursor ? 1 : undefined,
    });
    if (batch.length === 0) break;

    for (const note of batch) {
      processed += 1;
      const properties = readNoteProperties(note.tags);
      if (!properties.remindAt || isScheduleComplete(properties, now)) continue;

      const occurrence = currentOccurrence(properties, now, LOOKBACK_MINUTES);
      if (!occurrence) continue;
      due += 1;

      const key = occurrenceKey(occurrence.value);
      for (const channel of channels) {
        const where = {
          userId_noteId_occurrence_channel: {
            userId: note.userId,
            noteId: note.id,
            occurrence: key,
            channel,
          },
        };

        const existing = await prisma.reminderDelivery.findUnique({ where });
        if (existing?.status === "sent") {
          skipped += 1;
          continue;
        }
        if (existing && existing.attempts >= MAX_ATTEMPTS) {
          skipped += 1;
          continue;
        }

        try {
          const delivery =
            existing ??
            (await prisma.reminderDelivery.create({
              data: {
                userId: note.userId,
                noteId: note.id,
                occurrence: key,
                channel,
                payload: JSON.stringify({
                  title: note.title,
                  occurrence: occurrence.value,
                }),
              },
            }));

          const [result] = await deliverReminder(
            {
              userId: note.userId,
              noteId: note.id,
              userEmail: note.user.email,
              title: note.title,
              content: note.content,
              occurrence: occurrence.value,
            },
            [channel],
          );

          await prisma.reminderDelivery.update({
            where: { id: delivery.id },
            data: {
              status: result?.ok ? "sent" : "failed",
              attempts: delivery.attempts + 1,
              error: result?.error ?? null,
              sentAt: result?.ok ? new Date() : null,
            },
          });

          if (result?.ok) {
            if (existing) retried += 1;
            else sent += 1;
          } else {
            failed += 1;
            failures.push({
              noteId: note.id,
              channel,
              error: result?.error ?? "Unknown delivery error",
            });
          }
        } catch (error) {
          failed += 1;
          failures.push({
            noteId: note.id,
            channel,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }
    }

    cursor = batch[batch.length - 1].id;
  }

  return NextResponse.json(
    {
      channels,
      processed,
      due,
      sent,
      retried,
      skipped,
      failed,
      failures,
    },
    { headers: CRON_HEADERS },
  );
}

export const GET = runScheduledReminders;
export const POST = runScheduledReminders;
