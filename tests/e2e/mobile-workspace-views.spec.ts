import { expect, test, type Locator, type Page } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

test.use({
  viewport: { width: 320, height: 700 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).tap();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .tap();
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const state = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(state.scrollWidth, `${label} page width`).toBeLessThanOrEqual(
    state.clientWidth + 1,
  );
}

async function expectTouchHeight(locator: Locator, label: string) {
  const height = await locator.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  expect(height, `${label} touch height`).toBeGreaterThanOrEqual(44);
}

test("board columns and controls fit a 320px phone", async ({ page }) => {
  const title = `Mobile board ${Date.now()}`;
  await createNote(page.request, title, "Body", ["type/task", "status/todo"]);
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await chooseView(page, "Board");

  const board = page.locator("[data-view-board]");
  await expect(board).toBeVisible();
  for (const label of ["To do", "In progress", "Done", "Canceled"]) {
    await expect(board.getByRole("heading", { name: label })).toBeVisible();
  }

  const card = board
    .locator('[data-board-column="todo"] [data-board-card]')
    .filter({ hasText: title });
  await expect(card).toBeVisible();
  await expectTouchHeight(
    card.getByRole("button", { name: `Edit task properties for ${title}` }),
    "board inspector toggle",
  );
  await expectTouchHeight(
    card.getByRole("button", { name: `Move ${title} to next column` }),
    "board move",
  );
  await expectNoHorizontalOverflow(page, "board");

  await card
    .getByRole("button", { name: `Edit task properties for ${title}` })
    .tap();
  await expect(page.locator("[data-note-property-inspector]")).toBeVisible();
  await expectNoHorizontalOverflow(page, "board with inspector");
  await page.keyboard.press("Escape");
});

test("table scrolls horizontally without widening a 320px phone", async ({
  page,
}) => {
  const title = `Mobile table ${Date.now()}`;
  await createNote(page.request, title, "Body", [
    "type/task",
    "status/todo",
    "priority/high",
    "due/2026-12-03",
    "visible-tag",
  ]);
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await chooseView(page, "Table");

  const table = page.locator("[data-view-table]");
  await expect(table).toBeVisible();
  const overflow = await table.evaluate((element) => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeGreaterThan(overflow.clientWidth);
  await expectNoHorizontalOverflow(page, "table");

  await expectTouchHeight(
    table.getByRole("button", { name: "Sort by Due" }),
    "table sort",
  );
  await expectTouchHeight(
    table.getByRole("combobox", { name: `Status for ${title}` }),
    "table status control",
  );
});

test("calendar grid and day details fit a 320px phone", async ({ page }) => {
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const title = `Mobile calendar ${Date.now()}`;
  await createNote(page.request, title, "Body", ["type/task", `due/${day}`]);
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  await expect(calendar).toBeVisible();
  await expectNoHorizontalOverflow(page, "calendar");
  await expectTouchHeight(
    calendar.getByRole("button", { name: "Previous month" }),
    "calendar previous month",
  );
  await expectTouchHeight(
    calendar.getByRole("button", { name: "Next month" }),
    "calendar next month",
  );

  const today = calendar.locator(`[data-calendar-view-day][data-date="${day}"]`);
  await expectTouchHeight(today, "calendar day");
  await today.tap();
  await expect(calendar.locator("[data-calendar-details]")).toContainText(title);
  await expectNoHorizontalOverflow(page, "calendar with day details");
});

test("calendar hover card fits a 320px phone", async ({ page }) => {
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const title = `Mobile calendar card ${Date.now()}`;
  const note = await createNote(page.request, title, "Body", [
    "type/task",
    `due/${day}`,
  ]);
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  await expect(calendar).toBeVisible();
  await calendar
    .locator(`[data-calendar-view-day][data-date="${day}"]`)
    .tap();
  const detailsLink = calendar
    .locator(`[data-calendar-details-note="${note.id}"]`)
    .getByRole("link", { name: title });
  await detailsLink.focus();

  const card = page.locator('[data-note-preview-variant="calendar"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText(title);
  await expectNoHorizontalOverflow(page, "calendar hover card");

  const box = await card.boundingBox();
  expect(box, "calendar hover card bounds").not.toBeNull();
  expect(box?.x ?? 0).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(321);
});
