import { expect, test, type Page } from "@playwright/test";

import {
  createNote,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
  await expect(page.getByRole("dialog", { name: "Views" })).toHaveCount(0);
}

async function expectPageFits(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth, `${label} page width`).toBeLessThanOrEqual(
    metrics.clientWidth + 1,
  );
}

async function expectTouchTarget(
  locator: ReturnType<Page["locator"]>,
  label: string,
) {
  const height = await locator.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  expect(height, `${label} touch height`).toBeGreaterThanOrEqual(44);
}

function todayKey() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

test("rich note cards keep their elements inside every view at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const stamp = Date.now();
  const day = todayKey();
  const firstImage = await uploadImage(page.request);
  const secondImage = await uploadImage(page.request);
  const longTitle = `Card fit ${stamp} with a deliberately long title that should wrap without pushing any action off the card`;
  const body = [
    "A long opening paragraph with enough words to fill the excerpt and prove that every zone remains readable.",
    `![cover](/api/images/${firstImage.id})`,
    ...Array.from(
      { length: 8 },
      (_, index) =>
        `Paragraph ${index + 1} includes planning, review, and follow-up details that should stay clipped inside the note card.`,
    ),
    `![second](/api/images/${secondImage.id})`,
  ].join("\n\n");

  await createNote(page.request, longTitle, body, [
    "type/task",
    "status/doing",
    "priority/high",
    `due/${day}`,
    `remind/${day}T09:00`,
    "recur/weekly",
    "snooze/1h",
    "release",
    "planning",
    "review",
  ]);
  await createNote(
    page.request,
    `Reminder fit ${stamp} with an extra long title for the reminder row`,
    `![cover](/api/images/${secondImage.id})\n\nReminder body`,
    [
      "type/reminder",
      `remind/${day}T10:00`,
      "recur/daily",
      "snooze/30m",
      "follow-up",
    ],
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(String(stamp));
  await expect(page.getByRole("status").first()).toContainText("2 notes");

  const listCard = page.locator('[data-slot="card"]').first();
  await expect(listCard).toBeVisible();
  const listMetrics = await listCard.evaluate((node) => {
    const card = node as HTMLElement;
    const body = card.querySelector<HTMLElement>("[data-note-card-body]");
    const footer = card.querySelector<HTMLElement>("[data-note-card-footer]");
    return {
      bodyFits: body ? body.scrollWidth <= body.clientWidth + 1 : false,
      footerInside: footer
        ? footer.getBoundingClientRect().bottom <=
          card.getBoundingClientRect().bottom + 1
        : false,
    };
  });
  expect(listMetrics.bodyFits, JSON.stringify(listMetrics)).toBe(true);
  expect(listMetrics.footerInside, JSON.stringify(listMetrics)).toBe(true);
  await expectPageFits(page, "list");

  await chooseView(page, "Tasks");
  const taskRow = page.locator("[data-task-row]").first();
  await expect(taskRow).toContainText(longTitle);
  await expect(taskRow.locator("[data-task-summary]")).toBeVisible();
  const taskMetrics = await taskRow.evaluate((node) => ({
    fits: (node as HTMLElement).scrollWidth <=
      (node as HTMLElement).clientWidth + 1,
  }));
  expect(taskMetrics.fits).toBe(true);
  await expectTouchTarget(
    taskRow.getByRole("checkbox", { name: `Select ${longTitle}` }).locator(".."),
    "task bulk select",
  );
  await expectPageFits(page, "tasks");

  await chooseView(page, "Reminders");
  const reminderRow = page.locator("[data-reminder-row]").first();
  await expect(reminderRow).toContainText("Reminder fit");
  await expect(reminderRow.locator("[data-task-summary]")).toBeVisible();
  const reminderMetrics = await reminderRow.evaluate((node) => ({
    fits: (node as HTMLElement).scrollWidth <=
      (node as HTMLElement).clientWidth + 1,
  }));
  expect(reminderMetrics.fits).toBe(true);
  await expectPageFits(page, "reminders");

  await chooseView(page, "Board");
  const boardCard = page.locator("[data-board-card]").filter({ hasText: longTitle });
  await expect(boardCard).toBeVisible();
  const boardMetrics = await boardCard.evaluate((node) => ({
    fits: (node as HTMLElement).scrollWidth <=
      (node as HTMLElement).clientWidth + 1,
  }));
  expect(boardMetrics.fits).toBe(true);
  await expectTouchTarget(
    boardCard.getByRole("button", {
      name: `Edit task properties for ${longTitle}`,
    }),
    "board inspector toggle",
  );
  await expectPageFits(page, "board");

  await chooseView(page, "Table");
  const table = page.locator("[data-view-table]");
  await expect(table).toBeVisible();
  const tableRow = table.getByRole("row").filter({ hasText: longTitle });
  await expect(tableRow).toBeVisible();
  await expectTouchTarget(
    tableRow.getByRole("combobox", { name: `Status for ${longTitle}` }),
    "table status control",
  );
  await expectTouchTarget(
    tableRow.getByRole("combobox", { name: `Priority for ${longTitle}` }),
    "table priority control",
  );
  await expectTouchTarget(
    tableRow.getByLabel(`Due date for ${longTitle}`),
    "table due date control",
  );
  await expectPageFits(page, "table");

  await chooseView(page, "Calendar");
  const calendar = page.locator("[data-view-calendar]");
  await expect(calendar.locator("[data-calendar-details]")).toContainText(
    longTitle,
  );
  const detailRow = calendar
    .locator("[data-calendar-details] li")
    .filter({ hasText: longTitle });
  await expect(detailRow.locator("[data-task-summary]")).toBeVisible();
  const detailMetrics = await detailRow.evaluate((node) => ({
    fits: (node as HTMLElement).scrollWidth <=
      (node as HTMLElement).clientWidth + 1,
  }));
  expect(detailMetrics.fits).toBe(true);
  await expectPageFits(page, "calendar");
});

test("select all stays usable while switching between every view", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 320, height: 800 });
  const stamp = Date.now();
  const day = todayKey();
  const first = `Select all first ${stamp}`;
  const second = `Select all second ${stamp}`;
  const plain = `Select all plain ${stamp}`;

  await createNote(page.request, first, "Body", [
    "type/task",
    `due/${day}`,
  ]);
  await createNote(page.request, second, "Body", [
    "type/task",
    `due/${day}`,
  ]);
  await createNote(page.request, plain, "Body");

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(String(stamp));
  await expect(page.getByRole("status").first()).toHaveText("3 notes");

  const selectAll = page.getByRole("button", { name: "Select all", exact: true });
  const bulkActions = page.getByRole("group", { name: "Bulk actions" });
  await selectAll.click();
  await expect(bulkActions).toContainText("3 selected");
  await expect(bulkActions).toContainText("3 loaded in this view");
  await expect(
    page.getByRole("checkbox", { name: `Select ${first}` }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: `Select ${plain}` }),
  ).toBeChecked();

  await chooseView(page, "Tasks");
  await expect(bulkActions).toContainText("3 selected");
  await expect(bulkActions).toContainText("2 in this view · 1 from other views");
  await expect(
    page.getByRole("checkbox", { name: `Select ${first}` }),
  ).toBeChecked();
  await page.getByRole("button", { name: "Clear selection", exact: true }).click();
  await expect(bulkActions).toHaveCount(0);

  await page.getByRole("button", { name: "Select all", exact: true }).click();
  await expect(bulkActions).toContainText("2 selected");
  await expect(bulkActions).toContainText("2 loaded in this view");
  await expect(
    page.getByRole("checkbox", { name: `Select ${second}` }),
  ).toBeChecked();

  await chooseView(page, "Board");
  await expect(bulkActions).toContainText("2 selected");
  await expect(
    page.getByRole("checkbox", { name: `Select ${first}` }),
  ).toBeChecked();

  await chooseView(page, "Table");
  await expect(bulkActions).toContainText("2 selected");
  await expect(
    page.getByRole("checkbox", { name: `Select ${second}` }),
  ).toBeChecked();

  await chooseView(page, "Calendar");
  await expect(bulkActions).toContainText("2 selected");
  await expect(
    page.getByRole("checkbox", { name: `Select ${first}` }),
  ).toBeChecked();

  await chooseView(page, "Reminders");
  await expect(bulkActions).toContainText("2 selected");

  await chooseView(page, "List");
  await expect(bulkActions).toContainText("2 selected");
  await expect(
    page.getByRole("checkbox", { name: `Select ${first}` }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: `Select ${plain}` }),
  ).not.toBeChecked();

  await page.getByRole("textbox", { name: "Search notes" }).fill("no matches");
  await expect(bulkActions).toHaveCount(0);
});
