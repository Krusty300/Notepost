import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  chooseCalendarDate,
  chooseComboboxOption,
  createNote,
  createNotebook,
  waitForNotesGrid,
} from "./helpers";

async function startAt(page: Page, path: string) {
  await page.goto(path);
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (
        key.startsWith("notes-app:view-state:v1:") ||
        key.startsWith("notes-app:saved-views:v1:")
      ) {
        localStorage.removeItem(key);
      }
    }
  });
  await page.reload();
}

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

async function readNoteTags(page: Page, id: string) {
  const response = await page.request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { tags: string[] }).tags;
}

function localISODate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

test("board columns, density, and card fields are configurable", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Board config ${stamp}`,
    "Body for the configurable board card",
    ["type/task", "status/todo", "visible-field-tag"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Board");

  await page.getByRole("button", { name: "Change view" }).click();
  const dialog = page.getByRole("dialog", { name: "Views" });
  await chooseComboboxOption(
    page,
    dialog.getByRole("combobox", { name: "Card density" }),
    "Dense",
  );
  await dialog.getByRole("checkbox", { name: "Tags", exact: true }).uncheck();
  await dialog
    .getByRole("group", { name: "Board columns" })
    .getByRole("checkbox", { name: "Canceled", exact: true })
    .uncheck();
  await dialog
    .getByRole("button", { name: "Move Done column up" })
    .click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  const board = page.locator("[data-view-board]");
  await expect(board).toHaveAttribute("data-density", "dense");
  const columnIds = await board
    .locator("[data-board-column]")
    .evaluateAll((columns) =>
      columns.map((column) => column.getAttribute("data-board-column")),
    );
  expect(columnIds).not.toContain("canceled");
  expect(columnIds.indexOf("done")).toBeLessThan(
    columnIds.indexOf("doing"),
  );

  const card = board
    .locator('[data-board-column="todo"] [data-board-card]')
    .filter({ hasText: note.title });
  await expect(card).toHaveAttribute("data-density", "dense");
  await expect(card).toContainText("Body for the configurable board card");
  await expect(card).not.toContainText("#visible-field-tag");
});

test("table view edits notebook and tags inline", async ({ page }) => {
  const stamp = String(Date.now());
  const firstNotebook = await createNotebook(
    page.request,
    `Table inline first ${stamp}`,
  );
  const secondNotebook = await createNotebook(
    page.request,
    `Table inline second ${stamp}`,
  );
  const note = await createNote(
    page.request,
    `Table inline ${stamp}`,
    "Body",
    ["alpha-tag"],
    firstNotebook.id,
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Table");

  const row = page
    .locator("[data-view-table] [data-table-row]")
    .filter({ hasText: note.title });
  await expect(row).toContainText(firstNotebook.name);

  await chooseComboboxOption(
    page,
    row.getByRole("combobox", { name: `Notebook for ${note.title}` }),
    secondNotebook.name,
  );
  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${note.id}`);
      const data = (await response.json()) as { notebookId: string | null };
      return data.notebookId;
    })
    .toBe(secondNotebook.id);

  await row
    .getByRole("button", {
      name: `Edit tags for ${note.title}. #alpha-tag`,
      exact: true,
    })
    .click();
  const tags = row.getByRole("textbox", { name: `Tags for ${note.title}` });
  await tags.fill("beta-tag");
  await tags.press("Enter");
  await expect
    .poll(async () => (await readNoteTags(page, note.id)).includes("beta-tag"))
    .toBe(true);
});

async function expectSharedTrigger(root: Locator, title: string) {
  const trigger = root.getByRole("button", {
    name: `Show actions for ${title}`,
  });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute("aria-haspopup", "menu");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  return trigger;
}

test("the shared three-dot trigger is available in every workspace view", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const month = [
    new Date().getFullYear(),
    String(new Date().getMonth() + 1).padStart(2, "0"),
  ].join("-");
  const day = `${month}-05`;
  const note = await createNote(page.request, `Shared trigger ${stamp}`, "Body", [
    "type/task",
    "status/todo",
    `due/${day}`,
  ]);

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await waitForNotesGrid(page);

  const card = page.locator('[data-slot="card"]').filter({ hasText: note.title });
  await expectSharedTrigger(card, note.title);

  await chooseView(page, "Board");
  const boardCard = page
    .locator("[data-board-card]")
    .filter({ hasText: note.title });
  await expectSharedTrigger(boardCard, note.title);

  await chooseView(page, "Table");
  const row = page
    .locator("[data-table-row]")
    .filter({ hasText: note.title });
  const tableTrigger = await expectSharedTrigger(row, note.title);
  await tableTrigger.click();
  const menu = page.getByRole("menu", { name: `Actions for ${note.title}` });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");

  await chooseView(page, "Calendar");
  const calendar = page.locator("[data-view-calendar]");
  await calendar.locator(`[data-calendar-view-day][data-date="${day}"]`).click();
  const details = calendar.locator(
    `[data-calendar-details-note="${note.id}"]`,
  );
  await expectSharedTrigger(details, note.title);
});

test("calendar chips drag to days and details rows fall back to inline due dates", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const month = [
    new Date().getFullYear(),
    String(new Date().getMonth() + 1).padStart(2, "0"),
  ].join("-");
  const firstDay = `${month}-05`;
  const secondDay = `${month}-06`;
  const thirdDay = `${month}-07`;
  const note = await createNote(
    page.request,
    `Calendar drag ${stamp}`,
    "Body",
    ["type/task", `due/${firstDay}`],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  const chip = calendar.locator(
    `[data-calendar-note-chip][data-note-id="${note.id}"]`,
  );
  await expect(chip).toBeVisible();
  await chip.dragTo(
    calendar.locator(`[data-calendar-view-day][data-date="${secondDay}"]`),
  );
  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith(`due/${secondDay}`),
      ),
    )
    .toBe(true);

  await calendar
    .locator(`[data-calendar-view-day][data-date="${secondDay}"]`)
    .click();
  const details = calendar.locator(
    `[data-calendar-details-note="${note.id}"]`,
  );
  await expect(details).toBeVisible();
  await chooseCalendarDate(
    page,
    details.getByLabel(`Calendar date for ${note.title}`),
    thirdDay,
    { expectTriggerAfter: false },
  );
  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith(`due/${thirdDay}`),
      ),
    )
    .toBe(true);
});

test("calendar Today dismisses a hover preview", async ({ page }) => {
  const stamp = String(Date.now());
  const day = localISODate();
  const note = await createNote(
    page.request,
    `Calendar today preview ${stamp}`,
    "Body",
    ["type/task", `due/${day}T09:00`],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  const chip = calendar.locator(
    `[data-calendar-note-chip][data-note-id="${note.id}"]`,
  );
  await expect(chip).toBeVisible();
  await chip.hover();

  const preview = page.locator("[data-note-preview]");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("data-note-preview-variant", "calendar");

  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(preview).toHaveCount(0);
});

test("calendar Select all includes remind-only notes", async ({ page }) => {
  const stamp = String(Date.now());
  const now = new Date();
  const day = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    "05",
  ].join("-");
  const note = await createNote(
    page.request,
    `Calendar reminder selection ${stamp}`,
    "Body",
    ["type/reminder", `remind/${day}T09:00`],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  await calendar.locator(`[data-calendar-view-day][data-date="${day}"]`).click();
  const details = calendar.locator(
    `[data-calendar-details-note="${note.id}"]`,
  );
  await expect(details).toBeVisible();

  await page.getByRole("button", { name: "Select all", exact: true }).click();
  await expect(page.getByRole("group", { name: "Bulk actions" })).toContainText(
    "1 selected",
  );
  await expect(
    details.getByRole("checkbox", { name: `Select ${note.title}` }),
  ).toBeChecked();
});

test("table status changes stamp completedAt", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Table completion ${stamp}`,
    "Body",
    ["type/task", "status/todo"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Table");

  const row = page
    .locator("[data-view-table] [data-table-row]")
    .filter({ hasText: note.title });
  await chooseComboboxOption(
    page,
    row.getByRole("combobox", { name: `Status for ${note.title}` }),
    "Done",
  );

  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(true);
});

test("board drag cannot start from the bulk-select label", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Board drag guard ${stamp}`,
    "Body",
    ["type/task", "status/todo"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Board");

  const board = page.locator("[data-view-board]");
  const card = board
    .locator('[data-board-column="todo"] [data-board-card]')
    .filter({ hasText: note.title });
  await expect(card).toBeVisible();

  const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
  await card.locator("[data-note-bulk-select]").dispatchEvent("dragstart", {
    dataTransfer,
  });

  expect(await card.getAttribute("data-dragging")).toBeNull();
  await expect(
    board.locator("[data-board-card]").filter({ hasText: note.title }),
  ).toHaveCount(1);
  await expect(card).toHaveAttribute("data-board-card-id", note.id);
});
