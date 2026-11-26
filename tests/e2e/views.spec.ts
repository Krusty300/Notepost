import { expect, test, type Page } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

async function clearViewStorage(page: Page) {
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
}

async function startAt(page: Page, path: string) {
  await page.goto(path);
  await clearViewStorage(page);
  await page.reload();
}

async function readNoteTags(page: Page, id: string) {
  const response = await page.request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  const data = (await response.json()) as { tags: string[] };
  return data.tags;
}

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

test("the view switcher is available across authenticated pages", async ({
  page,
}) => {
  const note = await createNote(page.request, `View switcher ${Date.now()}`);
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  for (const path of [
    "/notes",
    `/notes/${note.id}`,
    "/notes/trash",
    "/settings",
  ]) {
    await page.goto(path);
    const trigger = page.getByRole("button", { name: "Change view" }).first();
    await expect(trigger).toBeVisible();

    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Views" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("radiogroup", { name: "Workspace view" }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test("view selection persists without adding a view renderer", async ({
  page,
}) => {
  await createNote(page.request, `View selection ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "Board view" })
    .click();

  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Board view is selected.",
  );
  await expect(page.locator("[data-index]").first()).toBeVisible();
  await expect(page.locator("[data-view-board]")).toHaveCount(0);

  await page.reload();
  await waitForNotesGrid(page);
  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Board view is selected.",
  );
  await expect(trigger).toContainText("Board");

  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "List view" })
    .click();
  await expect(page.locator("[data-view-placeholder]")).toHaveCount(0);
});

test("saved views survive a reload", async ({ page }) => {
  await createNote(page.request, `Saved views ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  await trigger.click();
  let dialog = page.getByRole("dialog", { name: "Views" });
  await dialog.getByRole("button", { name: "Save current" }).click();
  await dialog
    .getByRole("textbox", { name: "Saved view name" })
    .fill("Focused notes");
  await dialog.getByRole("button", { name: "Save view" }).click();

  await expect(
    dialog.getByRole("button", { name: "Focused notes", exact: true }),
  ).toBeVisible();
  await expect(trigger).toContainText("Focused notes");

  await page.reload();
  await waitForNotesGrid(page);
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Views" });
  await expect(
    dialog.getByRole("button", { name: "Focused notes", exact: true }),
  ).toBeVisible();

  await dialog
    .getByRole("button", { name: "Delete view Focused notes" })
    .click();
  await expect(
    dialog.getByRole("button", { name: /Focused notes/ }),
  ).toHaveCount(0);
});

test("view keyboard chords switch views and open the save form", async ({
  page,
}) => {
  await createNote(page.request, `View chords ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  await page.keyboard.press("v");
  await page.keyboard.press("b");
  await expect(
    page.getByRole("button", { name: "Change view" }),
  ).toContainText("Board");

  await page.keyboard.press("v");
  await page.keyboard.press("s");
  const dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole("textbox", { name: "Saved view name" });
  await expect(input).toBeFocused();
  await input.fill("Keyboard view");
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(
    dialog.getByRole("button", { name: "Keyboard view", exact: true }),
  ).toBeVisible();
});

test("command palette can switch and save views", async ({ page }) => {
  await createNote(page.request, `Palette views ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  await page.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Calendar view");
  await palette.getByRole("option", { name: /Calendar view/ }).click();

  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Calendar view is selected.",
  );

  await page.getByRole("button", { name: "Open command palette" }).click();
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Save current view");
  await palette.getByRole("option", { name: /Save current view/ }).click();

  const dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("textbox", { name: "Saved view name" }),
  ).toBeFocused();
});

test("note properties are editable and reserved tags stay out of ordinary tag UI", async ({
  page,
}) => {
  const title = `Property editor ${Date.now()}`;
  const note = await createNote(page.request, title, "Body", [
    "visible-tag",
    "type/task",
    "status/todo",
    "priority/low",
    "due/2026-11-29",
    "remind/2026-11-29T08:00",
    "recur/daily",
    "snooze/15m",
  ]);
  await startAt(page, `/notes/${note.id}`);

  const panel = page.locator("[data-note-properties]");
  await expect(panel).toBeVisible();
  await expect(page.getByText("#visible-tag", { exact: true })).toBeVisible();
  for (const tag of [
    "#type/task",
    "#status/todo",
    "#priority/low",
    "#due/2026-11-29",
    "#remind/2026-11-29T08:00",
    "#recur/daily",
    "#snooze/15m",
  ]) {
    await expect(page.getByText(tag, { exact: true })).toHaveCount(0);
  }

  async function expectTag(tag: string, present = true) {
    await expect
      .poll(
        async () => (await readNoteTags(page, note.id)).includes(tag),
        `tag ${tag}`,
      )
      .toBe(present);
  }

  await panel.getByLabel("Task").uncheck();
  await expectTag("type/task", false);
  await panel.getByLabel("Task").check();
  await expectTag("type/task");

  await panel.getByLabel("Status").selectOption("doing");
  await expectTag("status/doing");
  await panel.getByLabel("Priority").selectOption("high");
  await expectTag("priority/high");

  await panel.getByLabel("Due date").fill("2026-12-01");
  await expectTag("due/2026-12-01");
  await panel.getByLabel("Due time").fill("09:30");
  await expectTag("due/2026-12-01T09:30");

  await panel.getByLabel("Reminder date").fill("2026-12-02");
  await expectTag("remind/2026-12-02T08:00");
  await panel.getByLabel("Reminder time").fill("07:15");
  await expectTag("remind/2026-12-02T07:15");

  await panel.getByLabel("Repeat").selectOption("weekly");
  await expectTag("recur/weekly");
  await panel.getByLabel("Snooze").selectOption("1h");
  await expectTag("snooze/1h");

  await panel.getByLabel("Completed").check();
  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(true);

  await expect
    .poll(async () => (await readNoteTags(page, note.id)).length)
    .toBeLessThanOrEqual(10);
});

test("the detail editor handoff keeps reserved tags out of the tags input", async ({
  page,
}) => {
  const note = await createNote(page.request, `Draft handoff ${Date.now()}`, "Body", [
    "visible-tag",
    "type/task",
    "status/doing",
    "priority/high",
  ]);
  await startAt(page, `/notes/${note.id}`);

  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/notes$/);
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel("Tags")).toHaveValue("visible-tag");
  await expect(editor.locator("[data-note-properties]")).toBeVisible();
  await expect(editor.getByLabel("Status")).toHaveValue("doing");
  await expect(editor.getByLabel("Priority")).toHaveValue("high");
});

test("tasks view filters, groups, and updates task properties", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const inProgress = await createNote(
    page.request,
    `Task in progress ${stamp}`,
    "Body",
    [
      "type/task",
      "status/doing",
      "priority/high",
      "due/2026-11-29",
      "work",
    ],
  );
  const toDo = await createNote(page.request, `Task to do ${stamp}`, "Body", [
    "type/task",
    "status/todo",
    "priority/low",
  ]);
  await createNote(page.request, `Task finished ${stamp}`, "Body", [
    "type/task",
    "status/done",
  ]);
  await createNote(page.request, `Task plain note ${stamp}`, "Body", ["work"]);

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await expect(page.getByRole("status").first()).toHaveText("3 notes");
  await chooseView(page, "Tasks");

  const view = page.locator("[data-view-tasks]");
  await expect(view).toBeVisible();
  await expect(page.locator("[data-index]")).toHaveCount(0);
  await expect(view.locator("[data-task-row]")).toHaveCount(2);
  await expect(view.getByRole("link", { name: inProgress.title })).toBeVisible();
  await expect(view.getByRole("link", { name: toDo.title })).toBeVisible();
  await expect(
    view.getByRole("link", { name: `Task finished ${stamp}` }),
  ).toHaveCount(0);
  await expect(
    view.getByRole("link", { name: `Task plain note ${stamp}` }),
  ).toHaveCount(0);
  await expect(
    view.getByRole("heading", { name: "In progress", exact: true }),
  ).toBeVisible();
  await expect(
    view.getByRole("heading", { name: "To do", exact: true }),
  ).toBeVisible();

  async function expectTaskTag(id: string, tag: string) {
    await expect
      .poll(async () => (await readNoteTags(page, id)).includes(tag), `tag ${tag}`)
      .toBe(true);
  }

  const inProgressRow = view
    .locator("[data-task-row]")
    .filter({ hasText: inProgress.title });
  await inProgressRow.getByRole("checkbox").focus();
  await page.keyboard.press("Space");
  await expectTaskTag(inProgress.id, "status/done");
  await expect
    .poll(async () =>
      (await readNoteTags(page, inProgress.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(true);
  await expect(inProgressRow).toHaveCount(0);

  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByLabel("Include completed tasks")
    .check();
  await page.keyboard.press("Escape");
  await expect(view.getByRole("link", { name: inProgress.title })).toBeVisible();
  await expect(
    view
      .locator("[data-task-row]")
      .filter({ hasText: inProgress.title })
      .getByRole("checkbox"),
  ).toBeChecked();
  await expect(view).toContainText("Completed");

  const toDoRow = view.locator("[data-task-row]").filter({ hasText: toDo.title });
  await toDoRow
    .getByRole("combobox", { name: `Status for ${toDo.title}` })
    .selectOption("doing");
  await expectTaskTag(toDo.id, "status/doing");
  await expect(
    view.getByRole("group", { name: "In progress" }).getByRole("link", {
      name: toDo.title,
    }),
  ).toBeVisible();

  await toDoRow
    .getByRole("combobox", { name: `Priority for ${toDo.title}` })
    .selectOption("medium");
  await expectTaskTag(toDo.id, "priority/medium");
  await toDoRow
    .getByLabel(`Due date for ${toDo.title}`)
    .fill("2026-12-06");
  await expectTaskTag(toDo.id, "due/2026-12-06");

  await expect(view.locator("[data-task-row][draggable]")).toHaveCount(0);
});

test("saved views restore filters and sort", async ({ page }) => {
  const stamp = String(Date.now());
  const target = await createNote(
    page.request,
    `Saved filter target ${stamp}`,
    "Body",
    ["type/task", "status/doing", "priority/high", `work-${stamp}`],
  );
  const other = await createNote(
    page.request,
    `Saved filter other ${stamp}`,
    "Body",
    ["type/task", "status/todo", "priority/low", `work-${stamp}`],
  );

  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  let dialog = page.getByRole("dialog", { name: "Views" });
  await page.getByRole("button", { name: "Change view" }).click();
  await dialog.getByLabel("Search in view").fill(stamp);
  await dialog.getByLabel("In progress").check();
  await dialog.getByLabel("High").check();
  await dialog.getByLabel("Sort").selectOption("title");
  await dialog.getByRole("button", { name: "Save current" }).click();
  await dialog.getByRole("textbox", { name: "Saved view name" }).fill("Filtered work");
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(
    dialog.getByRole("button", { name: "Filtered work", exact: true }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: target.title })).toBeVisible();
  await expect(page.getByRole("link", { name: other.title })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Search notes" })).toHaveValue(
    stamp,
  );

  await page.reload();
  await waitForNotesGrid(page);
  await expect(page.getByRole("link", { name: target.title })).toBeVisible();
  await expect(page.getByRole("link", { name: other.title })).toHaveCount(0);

  await page.getByRole("button", { name: "Change view" }).click();
  dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog.getByLabel("Search in view")).toHaveValue(stamp);
  await expect(dialog.getByLabel("In progress")).toBeChecked();
  await expect(dialog.getByLabel("High")).toBeChecked();
  await expect(dialog.getByLabel("Sort")).toHaveValue("title");

  await dialog.getByLabel("In progress").uncheck();
  await dialog.getByLabel("High").uncheck();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: target.title })).toBeVisible();
  await expect(page.getByRole("link", { name: other.title })).toBeVisible();

  await page.getByRole("button", { name: "Change view" }).click();
  dialog = page.getByRole("dialog", { name: "Views" });
  await dialog.getByRole("button", { name: "Filtered work", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Search notes" })).toHaveValue(
    stamp,
  );
  await expect(page.getByRole("link", { name: target.title })).toBeVisible();
  await expect(page.getByRole("link", { name: other.title })).toHaveCount(0);
});

test("the command palette hides reserved property tags", async ({ page }) => {
  const stamp = String(Date.now());
  const title = `Palette reserved tags ${stamp}`;
  await createNote(page.request, title, "Body", [
    "visible-tag",
    "type/task",
    "status/doing",
  ]);

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const search = palette.getByRole("combobox", {
    name: "Search commands and notes",
  });

  await search.fill("status/doing");
  await expect(palette.getByRole("option")).toHaveCount(0);

  await search.fill("visible-tag");
  await expect(
    palette.getByRole("option", { name: "Filter by #visible-tag" }),
  ).toBeVisible();

  await search.fill(title);
  const noteOption = palette.getByRole("option").filter({ hasText: title });
  await expect(noteOption).toContainText("#visible-tag");
  await expect(noteOption).not.toContainText("#type/task");
  await expect(noteOption).not.toContainText("#status/doing");
});
