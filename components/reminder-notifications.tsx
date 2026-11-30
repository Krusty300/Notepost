"use client";

import {
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { BellIcon, BellOffIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  notificationPermission,
  notificationsSupported,
  readNotifiedOccurrences,
  readReminderNotificationsEnabled,
  requestNotificationPermission,
  subscribeReminderNotifications,
  writeNotifiedOccurrences,
  writeReminderNotificationsEnabled,
} from "@/lib/browser-notifications";
import { readNoteProperties } from "@/lib/note-properties";
import type { Note } from "@/lib/notes-shared";
import {
  currentOccurrence,
  occurrenceKey,
} from "@/lib/reminder-scheduling";
import { cn } from "@/lib/utils";

const CHECK_INTERVAL_MS = 30_000;
const LOOKBACK_MINUTES = 5;

type ReminderNotificationsProps = {
  userId: string;
  notes: Note[];
  variant?: "compact" | "settings";
};

/** Requests permission and fires due reminders only while this app is open. */
export function ReminderNotifications({
  userId,
  notes,
  variant = "compact",
}: ReminderNotificationsProps) {
  const permission = useSyncExternalStore(
    () => () => undefined,
    notificationPermission,
    () => "unsupported" as const,
  );
  const enabled = useSyncExternalStore(
    subscribeReminderNotifications,
    () =>
      permission === "granted" && readReminderNotificationsEnabled(userId),
    () => false,
  );
  const [status, setStatus] = useState<string | null>(null);

  const toggle = useCallback(async () => {
    if (enabled) {
      writeReminderNotificationsEnabled(userId, false);
      setStatus("Browser reminders turned off.");
      return;
    }

    if (!notificationsSupported()) {
      setStatus("This browser does not support desktop notifications.");
      return;
    }

    const next = await requestNotificationPermission();
    if (next === "granted") {
      writeReminderNotificationsEnabled(userId, true);
      setStatus("Browser reminders will appear while this tab is open.");
    } else if (next === "denied") {
      setStatus("Notifications are blocked in your browser settings.");
    } else {
      setStatus("Notification permission was not granted.");
    }
  }, [enabled, userId]);

  useEffect(() => {
    if (!enabled || permission !== "granted") return;

    const check = () => {
      const now = new Date();
      const seen = readNotifiedOccurrences(userId);
      let changed = false;

      for (const note of notes) {
        const properties = readNoteProperties(note.tags);
        if (!properties.remindAt || !properties.kind || properties.kind === "note") {
          continue;
        }

        const occurrence = currentOccurrence(properties, now, LOOKBACK_MINUTES);
        if (!occurrence) continue;

        const key = occurrenceKey(occurrence.value);
        const dedupeKey = `${note.id}:${key}`;
        if (seen[dedupeKey]) continue;

        try {
          const notification = new Notification(note.title || "Reminder", {
            body: note.content.trim().replace(/\s+/g, " ").slice(0, 160) ||
              `Due at ${occurrence.value.replace("T", " ")}`,
            tag: key,
          });
          notification.onclick = () => {
            window.focus();
            notification.close();
          };
        } catch {
          // Some browsers require a service worker; dedupe anyway to avoid a loop.
        }

        seen[dedupeKey] = Date.now();
        changed = true;
      }

      if (changed) writeNotifiedOccurrences(userId, seen);
    };

    check();
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, notes, permission, userId]);

  const blocked = permission === "denied" || permission === "unsupported";
  const label = enabled
    ? "Reminders on"
    : permission === "denied"
      ? "Notifications blocked"
      : "Enable reminders";

  return (
    <div
      data-reminder-notifications=""
      className={cn(
        variant === "settings"
          ? "space-y-2"
          : "flex flex-wrap items-center gap-2",
      )}
    >
      <Button
        type="button"
        size="sm"
        variant={enabled ? "secondary" : "outline"}
        disabled={blocked && !enabled}
        onClick={() => void toggle()}
        aria-label={label}
      >
        {enabled ? (
          <BellIcon aria-hidden />
        ) : (
          <BellOffIcon aria-hidden />
        )}
        {label}
      </Button>
      {status && (
        <span role="status" className="text-xs text-muted-foreground">
          {status}
        </span>
      )}
      {variant === "settings" && (
        <p className="text-xs text-muted-foreground">
          Due task and reminder notifications appear while this tab is open.
          Turn on scheduled email or webhook delivery separately with the
          reminder cron endpoint.
        </p>
      )}
    </div>
  );
}
