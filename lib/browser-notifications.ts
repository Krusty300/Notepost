/** Client-safe helpers for app-open reminder notifications. */

const listeners = new Set<() => void>();

export function subscribeReminderNotifications(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitReminderNotificationsChange() {
  for (const listener of listeners) listener();
}

export function reminderNotificationKey(userId: string) {
  return `notepost:reminder-notifications:${userId}`;
}

export function notifiedOccurrenceKey(userId: string) {
  return `notepost:notified-occurrences:${userId}`;
}

export function notificationsSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

export function readReminderNotificationsEnabled(userId: string) {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(reminderNotificationKey(userId)) === "true";
  } catch {
    return false;
  }
}

export function writeReminderNotificationsEnabled(userId: string, enabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(reminderNotificationKey(userId), String(enabled));
  } catch {
    // Storage can be unavailable in private browsing.
  }
  emitReminderNotificationsChange();
}

export function readNotifiedOccurrences(userId: string): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(notifiedOccurrenceKey(userId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && Number.isFinite(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

export function writeNotifiedOccurrences(
  userId: string,
  seen: Record<string, number>,
) {
  if (typeof window === "undefined") return;
  try {
    // Keep only a day of keys so storage does not grow forever.
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const pruned = Object.fromEntries(
      Object.entries(seen).filter(([, timestamp]) => timestamp >= cutoff),
    );
    window.localStorage.setItem(notifiedOccurrenceKey(userId), JSON.stringify(pruned));
  } catch {
    // Notification dedupe is best-effort.
  }
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return "unsupported" as const;
  return Notification.requestPermission();
}
