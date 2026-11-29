import { expect, test, type Page } from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid, type CreatedNote } from "./helpers";

function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

test("uploaded images and title previews appear in every workspace view", async ({
  page,
}) => {
  const stamp = Date.now();
  const image = await uploadImage(page.request);
  const day = localDate();
  const content = `Details for the cross-view notes.\n\n![pixel](/api/images/${image.id})`;

  const taskTitle = `Image task ${stamp}`;
  const task = await createNote(page.request, taskTitle, content, [
    "type/task",
    "status/doing",
    `due/${day}`,
  ]);
  const reminderTitle = `Image reminder ${stamp}`;
  const reminder = await createNote(page.request, reminderTitle, content, [
    "type/reminder",
    `remind/${day}T09:00`,
    `due/${day}`,
  ]);

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const views: ReadonlyArray<{
    label: string;
    row: string;
    notes: CreatedNote[];
  }> = [
    { label: "Tasks", row: "[data-task-row]", notes: [task] },
    { label: "Reminders", row: "[data-reminder-row]", notes: [reminder] },
    { label: "Board", row: "[data-board-card]", notes: [task] },
    { label: "Table", row: "[data-table-row]", notes: [task, reminder] },
    {
      label: "Calendar",
      row: "[data-calendar-details] li",
      notes: [task, reminder],
    },
  ];

  for (const view of views) {
    await chooseView(page, view.label);

    for (const note of view.notes) {
      const row = page.locator(view.row).filter({ hasText: note.title });
      await expect(row, `${view.label} row for ${note.title}`).toBeVisible();
      await expect(
        row.locator("[data-note-image-thumb]"),
        `${view.label} thumbnail for ${note.title}`,
      ).toBeVisible();

      const titleLink = row.getByRole("link", {
        name: note.title,
        exact: true,
      });
      await titleLink.hover();
      const panel = page.locator('[data-note-preview][role="dialog"]');
      await expect(panel, `${view.label} preview for ${note.title}`).toBeVisible();
      await expect(panel).toContainText(note.title);
      await expect(
        panel.getByRole("link", { name: "Open full note" }),
      ).toHaveAttribute("href", `/notes/${note.id}`);

      await page.mouse.move(0, 0);
      await expect(panel).toHaveCount(0);
    }
  }
});

test("note card open link uses the shared open-note button", async ({
  page,
}) => {
  const title = `Open button ${Date.now()}`;
  const note = await createNote(page.request, title);

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const open = page
    .getByRole("link", { name: "Open note", exact: true })
    .and(page.locator(`a[href="/notes/${note.id}"]`));

  await expect(open).toBeVisible();
  await expect(open).toHaveClass(/bg-primary/);
  await expect(open.locator("svg")).toHaveCount(1);
});
