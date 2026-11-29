import { expect, test } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

test("pinning a note preserves its content and tags", async ({ page }) => {
  const title = `Pin regression ${Date.now()}`;
  const note = await createNote(page.request, title, "Important body", [
    "alpha",
    "beta",
  ]);

  const response = await page.request.patch(`/api/notes/${note.id}`, {
    data: { pinned: true },
  });
  expect(response.ok(), await response.text()).toBeTruthy();

  const saved = await (await page.request.get(`/api/notes/${note.id}`)).json();
  expect(saved).toMatchObject({
    pinned: true,
    content: "Important body",
    tags: ["alpha", "beta"],
  });

  await page.goto("/notes");
  await expect(
    page.getByLabel("Your notes").getByText(title),
  ).toBeVisible();
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: title })
      .locator('[title="Pinned"]'),
  ).toBeVisible();
});

test("note actions open only from the visible three-dot button", async ({
  page,
}) => {
  const title = `Actions visibility ${Date.now()}`;
  await createNote(page.request, title, "Action body");
  await page.goto("/notes");

  const card = page.locator('[data-slot="card"]').filter({ hasText: title });
  const trigger = card.getByRole("button", {
    name: `Show actions for ${title}`,
  });
  await expect(card).toBeVisible();
  await expect(trigger).toBeVisible();
  expect(
    await trigger.evaluate((element) => getComputedStyle(element).opacity),
  ).toBe("1");
  await expect(page.locator("[data-note-card-actions]")).toHaveCount(0);

  await card.hover();
  await page.waitForTimeout(300);
  await expect(page.locator("[data-note-card-actions]")).toHaveCount(0);

  await trigger.click();
  const menu = page.getByRole("menu", { name: `Actions for ${title}` });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(
    menu.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("deleting a note can be undone", async ({ page }) => {
  await createNote(page.request, "Undo me", "Temporary body");
  await page.goto("/notes");

  const card = page.locator('[data-slot="card"]').filter({ hasText: "Undo me" });
  await expect(card).toBeVisible();

  await card
    .getByRole("button", { name: "Show actions for Undo me" })
    .click();
  await page
    .getByRole("menu", { name: "Actions for Undo me" })
    .getByRole("menuitem", { name: "Delete" })
    .click();

  await expect(card).toHaveCount(0);
  const undo = page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toHaveAttribute("data-toast-undo", "");
  await undo.click();
  await expect(card).toBeVisible();
});

test("card actions adapt to the note kind", async ({ page }) => {
  const stamp = Date.now();
  const taskTitle = `Actions task ${stamp}`;
  const reminderTitle = `Actions reminder ${stamp}`;
  const noteTitle = `Actions plain note ${stamp}`;
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");

  const task = await createNote(page.request, taskTitle, "Task body", [
    "type/task",
    "status/todo",
    "priority/medium",
  ]);
  const reminder = await createNote(page.request, reminderTitle, "Reminder body", [
    "type/reminder",
    `remind/${today}`,
  ]);
  const plain = await createNote(page.request, noteTitle, "Plain body");

  const readTags = async (id: string) => {
    const response = await page.request.get(`/api/notes/${id}`);
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as { tags: string[] }).tags;
  };

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const openMenu = async (title: string) => {
    await page
      .getByRole("button", { name: `Show actions for ${title}` })
      .click();
    return page.getByRole("menu", { name: `Actions for ${title}` });
  };

  const taskMenu = await openMenu(taskTitle);
  await expect(taskMenu.getByRole("group", { name: "Task" })).toBeVisible();
  await expect(
    taskMenu.getByRole("menuitem", { name: "Mark complete" }),
  ).toBeVisible();
  await expect(
    taskMenu.getByRole("menuitem", { name: "Change status" }),
  ).toBeVisible();
  await expect(
    taskMenu.getByRole("menuitem", { name: "Change priority" }),
  ).toBeVisible();
  await expect(
    taskMenu.getByRole("menuitem", { name: "Set due date" }),
  ).toBeVisible();
  await taskMenu.getByRole("menuitem", { name: "Mark complete" }).click();
  await expect
    .poll(async () => (await readTags(task.id)).includes("status/done"))
    .toBe(true);
  await expect(
    page.getByRole("status").filter({ hasText: "Task marked complete." }),
  ).toBeVisible();

  const reminderMenu = await openMenu(reminderTitle);
  await expect(
    reminderMenu.getByRole("group", { name: "Reminder" }),
  ).toBeVisible();
  await expect(
    reminderMenu.getByRole("menuitem", { name: "Snooze" }),
  ).toBeVisible();
  await expect(
    reminderMenu.getByRole("menuitem", { name: "Dismiss" }),
  ).toBeVisible();
  await expect(
    reminderMenu.getByRole("menuitem", { name: "Reschedule" }),
  ).toBeVisible();
  await reminderMenu.getByRole("menuitem", { name: "Snooze" }).click();
  await expect(page.locator("[data-action-submenu='snooze']")).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Back to actions" }),
  ).toBeFocused();
  await page.getByRole("menuitem", { name: "15 minutes" }).click();
  await expect
    .poll(async () => (await readTags(reminder.id)).includes("snooze/15m"))
    .toBe(true);
  await expect(
    page.getByRole("status").filter({ hasText: "Snoozed for 15 minutes." }),
  ).toBeVisible();

  const plainMenu = await openMenu(noteTitle);
  await expect(plainMenu.getByRole("group", { name: "Note" })).toBeVisible();
  await expect(
    plainMenu.getByRole("menuitem", { name: "Duplicate" }),
  ).toBeVisible();
  await plainMenu
    .getByRole("menuitem", { name: "Convert to task or reminder" })
    .click();
  await expect(page.locator("[data-action-submenu='convert']")).toBeVisible();
  await page.getByRole("menuitem", { name: "Task", exact: true }).click();
  await expect
    .poll(async () => (await readTags(plain.id)).includes("type/task"))
    .toBe(true);
  await expect(
    page.getByRole("status").filter({ hasText: "Converted to task." }),
  ).toBeVisible();

  expect(plain.tags).toEqual([]);
});

test("pinning from a card menu shows a pending state and a toast", async ({
  page,
}) => {
  const title = `Actions pin feedback ${Date.now()}`;
  const note = await createNote(page.request, title, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const target = `**/api/notes/${note.id}`;
  await page.route(target, async (route) => {
    if (route.request().method() === "PATCH") {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    await route.continue();
  });

  await page
    .getByRole("button", { name: `Show actions for ${title}` })
    .click();
  const menu = page.getByRole("menu", { name: `Actions for ${title}` });
  await menu.getByRole("menuitemcheckbox", { name: "Pin" }).click();

  await expect(
    menu.getByRole("menuitemcheckbox", { name: "Saving…" }),
  ).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeDisabled();
  await expect(
    page.getByRole("status").filter({ hasText: "Note pinned." }),
  ).toBeVisible();
});

test("bulk actions pin and tag selected notes", async ({ page }) => {
  const first = await createNote(page.request, "Bulk one", "First body");
  const second = await createNote(page.request, "Bulk two", "Second body");
  await page.goto("/notes");

  await page.getByRole("checkbox", { name: "Select Bulk one" }).check();
  await page.getByRole("checkbox", { name: "Select Bulk two" }).check();

  const bulkActions = page.getByRole("group", { name: "Bulk actions" });
  await bulkActions
    .getByRole("textbox", { name: "Tag for selected notes" })
    .fill("#bulktag");
  await bulkActions.getByRole("button", { name: "Add tag" }).click();

  // Each bulk action clears the selection, so select the notes again.
  await expect
    .poll(async () => page.getByRole("checkbox", { name: "Select Bulk one" }).isChecked())
    .toBe(false);
  await page.getByRole("checkbox", { name: "Select Bulk one" }).check();
  await page.getByRole("checkbox", { name: "Select Bulk two" }).check();
  await bulkActions.getByRole("button", { name: "Pin", exact: true }).click();

  await expect
    .poll(async () => {
      const ids = [first.id, second.id];
      const notes = await Promise.all(
        ids.map(async (id) =>
          (await (await page.request.get(`/api/notes/${id}`)).json()) as {
            pinned: boolean;
            tags: string[];
          },
        ),
      );
      return notes.every(
        (note) => note.pinned && note.tags.includes("bulktag"),
      );
    })
    .toBe(true);
});
