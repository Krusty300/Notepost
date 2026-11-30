import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  E2E_CRON_SECRET,
  createNote,
  openNoteProperties,
} from "./helpers";

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateString(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function dateTimeString(date: Date) {
  return `${dateString(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function afterDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function nextFriday() {
  const today = new Date();
  const mondayOffset = (today.getDay() + 6) % 7;
  const monday = afterDays(7 - mondayOffset);
  monday.setDate(monday.getDate() + 4);
  return dateString(monday);
}

async function readTags(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { tags: string[] }).tags;
}

test("date phrases in the task form populate due and reminder fields", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Date phrases ${stamp}`, "Body", [
    "type/task",
    "status/todo",
  ]);

  await page.goto(`/notes/${note.id}`);
  const panel = await openNoteProperties(page);
  await panel.getByRole("button", { name: "Open task form" }).click();
  const form = page.locator("[data-task-form-popover]");
  await expect(form).toBeVisible();

  await form.getByLabel("Due phrase").fill("tomorrow 3pm");
  await form.getByLabel("Due phrase").press("Enter");
  await expect
    .poll(async () => readTags(page.request, note.id))
    .toContain(`due/${dateString(afterDays(1))}T15:00`);

  await form.getByLabel("Reminder phrase").fill("next Friday");
  await form.getByLabel("Reminder phrase").press("Enter");
  await expect
    .poll(async () => readTags(page.request, note.id))
    .toContain(`remind/${nextFriday()}`);
});

test("detail snooze history and recurrence exceptions persist", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const remindAt = dateTimeString(afterDays(1));
  const note = await createNote(
    page.request,
    `Reminder history ${stamp}`,
    "Body",
    ["type/reminder", `remind/${remindAt}`, "recur/daily"],
  );

  await page.goto(`/notes/${note.id}`);
  await expect(page.locator("[data-note-ready]")).toBeVisible();

  await page.locator("[data-note-quick-snooze]").click();
  await expect
    .poll(async () => readTags(page.request, note.id))
    .toContain("snooze/1d");
  const history = page.locator("[data-snooze-history]");
  await expect(history).toContainText("1 day");
  await expect(
    page.locator(
      "aside[aria-label='Note media, snooze history, and contents'] [data-snooze-history]",
    ),
  ).toHaveCount(1);

  await history.getByRole("button", { name: "Clear snooze history" }).click();
  await expect(history).toHaveCount(0);
  await expect
    .poll(async () =>
      (await readTags(page.request, note.id)).some((tag) =>
        tag.startsWith("snoozed/"),
      ),
    )
    .toBe(false);

  await page.locator("[data-detail-skip-occurrence]").click();
  await expect
    .poll(async () =>
      (await readTags(page.request, note.id)).some((tag) =>
        tag.startsWith("skip/"),
      ),
    )
    .toBe(true);

  const exceptions = page.locator("[data-recurrence-exceptions]");
  await exceptions.getByLabel("Move next occurrence phrase").fill("in 30 minutes");
  await exceptions.getByLabel("Move next occurrence phrase").press("Enter");
  await page.locator("[data-detail-move-occurrence]").click();
  await expect
    .poll(async () =>
      (await readTags(page.request, note.id)).some((tag) =>
        tag.startsWith("move/"),
      ),
    )
    .toBe(true);

  const tags = await readTags(page.request, note.id);
  expect(tags.filter((tag) => tag.startsWith("recur/"))).toEqual(["recur/daily"]);
});

test("recurring task stats show completion streaks", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Streak ${stamp}`,
    "Body",
    ["type/task", "status/todo", "recur/daily"],
  );

  // Three consecutive days ending today keep the streak active even if the
  // clock rolls over while the test is running.
  const base = new Date();
  const completionDays = [-2, -1, 0].map((offset) => {
    const date = new Date(base);
    date.setDate(date.getDate() + offset);
    return `${dateString(date)}T09:00`;
  });
  let tags = ["type/task", "status/done", "recur/daily"];
  for (const completion of completionDays) {
    const nextTags = [...tags, `completed/${completion}`];
    const response = await page.request.patch(`/api/notes/${note.id}`, {
      data: { tags: nextTags },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    tags = nextTags;
  }

  await page.goto(`/notes/${note.id}`);
  await expect(page.locator("[data-task-stats]")).toContainText(
    "Current streak: 3 days",
  );
  await expect(page.locator("[data-task-stats]")).toContainText("Longest: 3");
  await expect(page.locator("[data-task-stats]")).toContainText("Completed: 3");
});

test("reminder cron requires the bearer secret and reports delivery channels", async ({
  page,
}) => {
  const unauthorized = await page.request.get("/api/cron/reminders");
  expect(unauthorized.status()).toBe(401);

  const response = await page.request.get("/api/cron/reminders", {
    headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` },
  });
  expect(response.status(), await response.text()).toBe(200);
  const body = (await response.json()) as {
    channels: string[];
    processed: number;
    due: number;
  };
  expect(Array.isArray(body.channels)).toBe(true);
  expect(body.processed).toBeGreaterThanOrEqual(0);
  expect(body.due).toBeGreaterThanOrEqual(0);
});

test("browser reminders can be enabled from the notes header", async ({
  page,
}) => {
  // Headless Chromium reports notifications as blocked by default. Stub the
  // permission API so this test exercises the app's permission flow directly.
  await page.addInitScript(() => {
    class TestNotification {
      static permission = "default";
      static async requestPermission() {
        TestNotification.permission = "granted";
        return "granted";
      }
      onclick: (() => void) | null = null;
      constructor(title: string, options?: unknown) {
        void title;
        void options;
      }
      close() {}
    }
    Object.defineProperty(window, "Notification", {
      value: TestNotification,
      configurable: true,
    });
  });
  await page.goto("/notes");

  const control = page.locator("[data-reminder-notifications]").first();
  await expect(control).toBeVisible();
  await control
    .getByRole("button", { name: "Enable reminders" })
    .click();
  await expect(
    control.getByRole("button", { name: "Reminders on" }),
  ).toBeVisible();
  await expect(control.getByRole("status")).toContainText(
    "while this tab is open",
  );
});
