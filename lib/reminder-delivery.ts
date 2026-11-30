/** HTTP-based reminder delivery using only Node/Web built-ins. */

import { createHmac } from "node:crypto";

import { serverEnv } from "@/lib/env";

export type ReminderMessage = {
  userId: string;
  noteId: string;
  userEmail: string;
  title: string;
  content: string;
  occurrence: string;
};

export type DeliveryResult = {
  channel: "email" | "webhook";
  ok: boolean;
  error?: string;
};

export function reminderChannels() {
  const channels: Array<"email" | "webhook"> = [];
  if (serverEnv.EMAIL_API_URL && serverEnv.EMAIL_API_KEY && serverEnv.EMAIL_FROM) {
    channels.push("email");
  }
  if (serverEnv.REMINDER_WEBHOOK_URL) channels.push("webhook");
  return channels;
}

function snippet(content: string) {
  const text = content.replace(/\s+/g, " ").trim();
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

export function webhookSignature(body: string, timestamp: string) {
  const secret = serverEnv.REMINDER_WEBHOOK_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

async function sendEmail(message: ReminderMessage) {
  const response = await fetch(serverEnv.EMAIL_API_URL!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serverEnv.EMAIL_API_KEY!}`,
    },
    body: JSON.stringify({
      from: serverEnv.EMAIL_FROM!,
      to: [message.userEmail],
      subject: `Reminder: ${message.title || "Untitled note"}`,
      text: [
        `Your Notepost reminder is due (${message.occurrence}).`,
        "",
        message.title || "Untitled note",
        snippet(message.content),
      ]
        .filter(Boolean)
        .join("\n"),
    }),
  });
  if (!response.ok) throw new Error(`Email API returned ${response.status}`);
}

async function sendWebhook(message: ReminderMessage) {
  const body = JSON.stringify({
    type: "reminder.due",
    userId: message.userId,
    noteId: message.noteId,
    title: message.title,
    content: snippet(message.content),
    occurrence: message.occurrence,
    sentAt: new Date().toISOString(),
  });
  const timestamp = Date.now().toString();
  const signature = webhookSignature(body, timestamp);

  const response = await fetch(serverEnv.REMINDER_WEBHOOK_URL!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(signature
        ? {
            "X-Notepost-Timestamp": timestamp,
            "X-Notepost-Signature": `sha256=${signature}`,
          }
        : {}),
    },
    body,
  });
  if (!response.ok) throw new Error(`Webhook returned ${response.status}`);
}

/** Delivers one reminder occurrence through every configured channel. */
export async function deliverReminder(
  message: ReminderMessage,
  channels = reminderChannels(),
): Promise<DeliveryResult[]> {
  const results: DeliveryResult[] = [];

  for (const channel of channels) {
    try {
      if (channel === "email") await sendEmail(message);
      else await sendWebhook(message);
      results.push({ channel, ok: true });
    } catch (error) {
      results.push({
        channel,
        ok: false,
        error: error instanceof Error ? error.message : "Unknown delivery error",
      });
    }
  }

  return results;
}
