import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  chooseCalendarDate,
  chooseCalendarTime,
  chooseComboboxOption,
  createNote,
  createNotebook,
  openNoteActions,
  openNoteProperties,
  openNotesMenu,
  waitForNotesGrid,
} from "./helpers";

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

async function chooseFormOption(
  page: Page,
  form: Locator,
  label: string,
  option: string,
) {
  await chooseComboboxOption(
    page,
    form.getByRole("combobox", { name: label }),
    option,
  );
}

async function expectPreviewBesideTitle(
  page: Page,
  row: Locator,
  title: string,
) {
  const link = row.getByRole("link", { name: title, exact: true });
  await link.hover();
  const preview = page.locator("[data-note-preview]");
  await expect(preview).toBeVisible();

  const linkBox = await link.boundingBox();
  const previewBox = await preview.boundingBox();
  expect(linkBox).not.toBeNull();
  expect(previewBox).not.toBeNull();
  expect(previewBox!.x).toBeGreaterThanOrEqual(linkBox!.x + linkBox!.width + 4);
  expect(previewBox!.x).toBeLessThan(linkBox!.x + linkBox!.width + 80);

  await page.mouse.move(0, 0);
  await expect(preview).toHaveCount(0);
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

test("settings default view uses the shared combobox", async ({ page }) => {
  await page.goto("/settings");
  const combo = page.getByRole("combobox", { name: "Default view" });
  await expect(combo).toBeVisible();
  await expect(combo).toHaveAttribute("aria-expanded", "false");

  await chooseComboboxOption(page, combo, "Tasks");
  await expect(combo).toHaveText("Tasks");

  await page.reload();
  await expect(
    page.getByRole("combobox", { name: "Default view" }),
  ).toHaveText("Tasks");
});

test("sort and grouping controls use the shared combobox", async ({ page }) => {
  await createNote(page.request, `Combobox sort ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const headerSort = page.getByRole("combobox", { name: "Sort notes" });
  await expect(headerSort).toHaveText("Pinned first");
  await chooseComboboxOption(page, headerSort, "Title");
  await expect(headerSort).toHaveText("Title");

  await page.getByRole("button", { name: "Change view" }).click();
  const dialog = page.getByRole("dialog", { name: "Views" });

  const group = dialog.getByRole("combobox", { name: "Group by" });
  await expect(group).toHaveText("Status");
  await chooseComboboxOption(page, group, "Notebook");
  await expect(group).toHaveText("Notebook");

  const dialogSort = dialog.getByRole("combobox", { name: "Sort" });
  await expect(dialogSort).toHaveText("Title");
  await chooseComboboxOption(page, dialogSort, "Recently updated");
  await expect(dialogSort).toHaveText("Recently updated");

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(headerSort).toHaveText("Recently updated");
});

test("view selection persists across a reload", async ({ page }) => {
  await createNote(page.request, `View selection ${Date.now()}`, "Body", [
    "type/task",
    "status/todo",
  ]);
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "Board view" })
    .click();

  await expect(page.locator("[data-view-board]")).toBeVisible();
  await expect(page.locator("[data-index]").first()).toHaveCount(0);

  await page.reload();
  await expect(page.locator("[data-view-board]")).toBeVisible({
    timeout: 10_000,
  });
  await expect(trigger).toContainText("Board");

  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "List view" })
    .click();
  await expect(page.locator("[data-view-board]")).toHaveCount(0);
  await expect(page.locator("[data-index]").first()).toBeVisible();
});

test("reloading never flashes the default list view", async ({ page }) => {
  await createNote(page.request, `View flash ${Date.now()}`, "Body", [
    "type/task",
    "status/todo",
  ]);
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  // Record every view-switcher label the browser paints, including the SSR
  // markup, so a wrong-view flash fails even if it disappears quickly.
  await page.addInitScript(() => {
    type TrackedWindow = Window & {
      __viewLabels?: string[];
      __viewObserver?: MutationObserver;
    };
    const tracked = window as TrackedWindow;
    tracked.__viewLabels = [];
    const record = () => {
      const label = document
        .querySelector("[data-view-switcher]")
        ?.getAttribute("aria-label");
      const labels = tracked.__viewLabels ?? [];
      if (label && labels[labels.length - 1] !== label) {
        tracked.__viewLabels = [...labels, label];
      }
    };
    tracked.__viewObserver = new MutationObserver(record);
    tracked.__viewObserver.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-label"],
    });
    document.addEventListener("DOMContentLoaded", record, { once: true });
  });

  async function paintedViewLabels() {
    return page.evaluate(
      () => (window as Window & { __viewLabels?: string[] }).__viewLabels ?? [],
    );
  }

  await chooseView(page, "Board");
  await expect(page.locator("[data-view-board]")).toBeVisible();

  await page.reload();
  await expect(page.locator("[data-view-board]")).toBeVisible({
    timeout: 10_000,
  });
  expect(await paintedViewLabels()).not.toContain("Change view: List");
  expect(await paintedViewLabels()).toContain("Change view: Board");

  await page.goto("/settings");
  await chooseComboboxOption(
    page,
    page.getByRole("combobox", { name: "Default view" }),
    "Board",
  );

  await page.goto("/notes");
  await page.reload();
  await expect(page.locator("[data-view-board]")).toBeVisible({
    timeout: 10_000,
  });
  expect(await paintedViewLabels()).not.toContain("Change view: List");
});

test("view selection survives opening a note and returning to the grid", async ({
  page,
}) => {
  const note = await createNote(
    page.request,
    `View round trip ${Date.now()}`,
    "Body",
    ["type/task", "status/todo"],
  );
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  await chooseView(page, "Board");
  await expect(page.locator("[data-view-board]")).toBeVisible();

  await page
    .locator("[data-board-card]")
    .filter({ hasText: note.title })
    .getByRole("link", { name: `Open note: ${note.title}` })
    .click();
  await expect(page).toHaveURL(`/notes/${note.id}`);

  await page.getByRole("button", { name: "Close note" }).click();
  await expect(page.locator("[data-view-board]")).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByRole("button", { name: "Change view" })).toContainText(
    "Board",
  );

  await page.reload();
  await expect(page.locator("[data-view-board]")).toBeVisible({
    timeout: 10_000,
  });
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

  await openNotesMenu(page);
  await page.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Calendar view");
  await palette.getByRole("option", { name: /Calendar view/ }).click();

  await expect(page.locator("[data-view-calendar]")).toBeVisible();

  await openNotesMenu(page);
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

  const panel = await openNoteProperties(page);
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

  await panel.getByRole("button", { name: "Open task form" }).click();
  const form = page.locator("[data-task-form-popover]");
  await expect(form).toBeVisible();

  async function expectTag(tag: string, present = true) {
    await expect
      .poll(
        async () => (await readNoteTags(page, note.id)).includes(tag),
        { message: `tag ${tag}`, timeout: 15_000 },
      )
      .toBe(present);
  }

  const kind = panel.getByRole("combobox", { name: "Kind" });
  await expect(kind).toHaveText("Task");
  await chooseComboboxOption(page, kind, "Note", { exact: false });
  await expectTag("type/task", false);
  await expectTag("type/note");
  await expect(form).toHaveCount(0);

  await chooseComboboxOption(page, kind, "Task", { exact: false });
  await expectTag("type/task");
  await expect(form).toHaveCount(0);
  await panel.getByRole("button", { name: "Open task form" }).click();
  await expect(form).toBeVisible();

  await chooseFormOption(page, form, "Status", "In progress");
  await expectTag("status/doing");
  await chooseFormOption(page, form, "Priority", "High");
  await expectTag("priority/high");

  await chooseCalendarDate(page, form.getByLabel("Due date"), "2026-12-01");
  await expectTag("due/2026-12-01");
  await chooseCalendarTime(page, form.getByLabel("Due time"), "09:30");
  await expectTag("due/2026-12-01T09:30");

  await chooseCalendarDate(
    page,
    form.getByLabel("Reminder date"),
    "2026-12-02",
  );
  await expectTag("remind/2026-12-02");
  await chooseCalendarTime(page, form.getByLabel("Reminder time"), "07:15");
  await expectTag("remind/2026-12-02T07:15");

  await chooseFormOption(page, form, "Repeat", "Weekly");
  await expectTag("recur/weekly");
  await chooseFormOption(page, form, "Snooze", "1 hour");
  await expectTag("snooze/1h");

  await form.getByLabel("Completed").check();
  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(true);
  await expect(form.getByRole("combobox", { name: "Status" })).toHaveText("Done");
  await expect(form.getByLabel("Completed")).toBeChecked();

  await chooseFormOption(page, form, "Status", "In progress");
  await expect(form.getByLabel("Completed")).not.toBeChecked();
  await expect
    .poll(async () =>
      (await readNoteTags(page, note.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(false);
  await chooseFormOption(page, form, "Status", "Done");
  await expect(form.getByLabel("Completed")).toBeChecked();
  await form.getByLabel("Completed").uncheck();
  await expect(form.getByRole("combobox", { name: "Status" })).toHaveText(
    "To do",
  );

  await expect
    .poll(async () => (await readNoteTags(page, note.id)).length)
    .toBeLessThanOrEqual(10);
});

test("task properties appear as badges in previews and trash, not reserved tags", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `Task badge surfaces ${stamp}`;
  const note = await createNote(page.request, title, "Body", [
    "visible-tag",
    "type/task",
    "status/doing",
    "priority/high",
    "due/2026-12-01",
  ]);

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  const cardLink = page.getByRole("link", { name: title });
  await expect(cardLink).toBeVisible();
  await cardLink.hover();

  const preview = page.locator("[data-note-preview]");
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("In progress");
  await expect(preview).toContainText("High priority");
  await expect(preview).toContainText("Due 2026-12-01");
  await expect(preview).toContainText("#visible-tag");
  for (const reserved of ["#type/task", "#status/doing", "#priority/high"]) {
    await expect(preview).not.toContainText(reserved);
  }

  const deletion = await page.request.delete(`/api/notes/${note.id}`);
  expect(deletion.ok(), await deletion.text()).toBeTruthy();

  await page.goto("/notes/trash");
  const trashed = page.locator("li").filter({ hasText: title });
  await expect(trashed).toBeVisible();
  await expect(trashed).toContainText("In progress");
  await expect(trashed).toContainText("High priority");
  await expect(trashed).toContainText("#visible-tag");
  for (const reserved of ["#type/task", "#status/doing", "#priority/high"]) {
    await expect(trashed).not.toContainText(reserved);
  }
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

  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel("Tags")).toHaveValue("visible-tag");
  const panel = editor.locator("[data-note-properties]");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Open task form" }).click();
  const form = page.locator("[data-task-form-popover]");
  await expect(form.getByRole("combobox", { name: "Status" })).toHaveText(
    "In progress",
  );
  await expect(form.getByRole("combobox", { name: "Priority" })).toHaveText(
    "High",
  );
});

test("task form opens as a popover in note detail and the editor", async ({
  page,
}) => {
  const note = await createNote(page.request, `Task form popover ${Date.now()}`, "Body", [
    "type/task",
    "status/doing",
    "priority/high",
    "due/2026-12-03",
  ]);
  await startAt(page, `/notes/${note.id}`);

  const detailPanel = await openNoteProperties(page);
  const detailTrigger = detailPanel.locator("[data-task-form-toggle]");
  const detailForm = page.locator("[data-task-form-popover]");
  await expect(detailTrigger).toHaveText("Open task form");
  await expect(detailTrigger).toHaveAttribute("aria-expanded", "false");
  await expect(detailForm).toHaveCount(0);
  await expect(detailPanel.locator("[data-task-summary]")).toContainText(
    "In progress",
  );

  await detailTrigger.click();
  await expect(detailForm.getByRole("combobox", { name: "Status" })).toHaveText(
    "In progress",
  );
  await expect(
    detailForm.getByRole("combobox", { name: "Priority" }),
  ).toHaveText("High");
  await expect(detailTrigger).toHaveAttribute("aria-expanded", "true");

  await detailForm.getByRole("button", { name: "Close task form" }).click();
  await expect(detailForm).toHaveCount(0);
  await expect(detailTrigger).toBeFocused();

  await detailTrigger.click();
  await expect(detailForm).toBeVisible();
  await detailForm.getByRole("combobox", { name: "Status" }).focus();
  await page.keyboard.press("Escape");
  await expect(detailForm).toHaveCount(0);
  await expect(detailTrigger).toBeFocused();

  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: "Edit" }).click();
  await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
  const editor = page.getByRole("dialog", { name: "Note editor" });
  const editorPanel = editor.locator("[data-note-properties]");
  const editorTrigger = editorPanel.locator("[data-task-form-toggle]");
  const editorForm = page.locator("[data-task-form-popover]");
  await expect(editorTrigger).toHaveAttribute("aria-expanded", "false");

  await editorTrigger.click();
  await expect(editorForm.getByRole("combobox", { name: "Status" })).toHaveText(
    "In progress",
  );
  await expect(
    editorForm.getByRole("combobox", { name: "Priority" }),
  ).toHaveText("High");

  const statusWidth = await editorForm
    .getByRole("combobox", { name: "Status" })
    .evaluate((element) => Math.round(element.getBoundingClientRect().width));
  expect(statusWidth).toBeGreaterThanOrEqual(280);

  await editorForm.getByRole("combobox", { name: "Status" }).focus();
  await page.keyboard.press("Escape");
  await expect(editorForm).toHaveCount(0);
  await expect(editor).toBeVisible();
  await expect(editorTrigger).toBeFocused();

  await editorTrigger.click();
  await expect(
    editorForm.getByRole("combobox", { name: "Priority" }),
  ).toHaveText("High");
  await editorForm.getByRole("button", { name: "Close task form" }).click();
  await expect(editorForm).toHaveCount(0);
});

test("new notes are standalone and only gain task controls when chosen", async ({
  page,
}) => {
  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const panel = editor.locator("[data-note-properties]");
  const kind = panel.getByRole("combobox", { name: "Kind" });
  const form = page.locator("[data-task-form-popover]");
  await expect(kind).toHaveText("Note");
  await expect(panel.locator("[data-task-summary]")).toHaveCount(0);
  await expect(panel.getByRole("button", { name: /Open .* form/ })).toHaveCount(
    0,
  );
  await expect(form).toHaveCount(0);

  await chooseComboboxOption(page, kind, "Task", { exact: false });
  const trigger = panel.getByRole("button", { name: "Open task form" });
  await expect(trigger).toBeVisible();
  await expect(form).toHaveCount(0);
  await trigger.click();
  await expect(form.getByRole("combobox", { name: "Status" })).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Close task form" }),
  ).toBeVisible();
});

test("legacy mixed tags stay on plain notes without task or reminder UI", async ({
  page,
}) => {
  const note = await createNote(
    page.request,
    `Legacy mixed ${Date.now()}`,
    "Body",
    [
      "type/note",
      "visible-tag",
      "status/doing",
      "priority/high",
      "remind/2026-12-02T08:00",
    ],
  );
  await startAt(page, `/notes/${note.id}`);

  const panel = await openNoteProperties(page);
  await expect(panel.getByRole("combobox", { name: "Kind" })).toHaveText("Note");
  await expect(panel.locator("[data-task-summary]")).toHaveCount(0);
  await expect(panel.locator("[data-task-form-toggle]")).toHaveCount(0);
  await expect(panel.locator("[data-reminder-form-toggle]")).toHaveCount(0);
  await expect(page.getByText("#visible-tag", { exact: true })).toBeVisible();
  for (const tag of ["#type/note", "#status/doing", "#remind/2026-12-02T08:00"]) {
    await expect(page.getByText(tag, { exact: true })).toHaveCount(0);
  }
});

test("reminders are a standalone kind with their own form and view", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `Reminder kind ${stamp}`;
  const task = await createNote(page.request, `Reminder task ${stamp}`, "Body", [
    "type/task",
    "status/todo",
  ]);
  const plain = await createNote(page.request, `Reminder plain ${stamp}`, "Body", [
    "work",
  ]);

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const panel = editor.locator("[data-note-properties]");
  const kind = panel.getByRole("combobox", { name: "Kind" });
  await chooseComboboxOption(page, kind, "Reminder", { exact: false });
  await expect(kind).toHaveText("Reminder");

  const trigger = panel.getByRole("button", { name: "Open reminder form" });
  await expect(trigger).toBeVisible();
  const form = page.locator("[data-reminder-form-popover]");
  await expect(form).toHaveCount(0);
  await trigger.click();
  await expect(form).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Reminder form" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Task form" })).toHaveCount(0);
  await expect(form.getByLabel("Reminder date")).toBeVisible();
  await expect(form.getByRole("combobox", { name: "Status" })).toHaveCount(0);
  await expect(form.getByRole("combobox", { name: "Priority" })).toHaveCount(0);
  await expect(form.getByLabel("Due date")).toHaveCount(0);

  await chooseCalendarDate(page, form.getByLabel("Reminder date"), "2026-12-04");
  await chooseCalendarTime(page, form.getByLabel("Reminder time"), "10:30");
  await chooseFormOption(page, form, "Repeat", "Weekly");
  await chooseFormOption(page, form, "Snooze", "15 minutes");
  await form.getByRole("button", { name: "Close reminder form" }).click();
  await expect(form).toHaveCount(0);

  await editor.getByLabel("Title").fill(title);
  await editor
    .getByRole("button", { name: /^(Add note|Save changes)$/ })
    .click();
  await expect(editor).toHaveCount(0);

  let reminderId = "";
  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: title, limit: "50" },
      });
      const data = (await response.json()) as {
        notes: Array<{ id: string; title: string }>;
      };
      reminderId = data.notes.find((note) => note.title === title)?.id ?? "";
      return reminderId;
    })
    .toBeTruthy();

  const tags = await readNoteTags(page, reminderId);
  expect(tags).toContain("type/reminder");
  expect(tags).toContain("remind/2026-12-04T10:30");
  expect(tags).toContain("recur/weekly");
  expect(tags).toContain("snooze/15m");
  expect(tags).not.toContain("status/todo");

  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Reminders");
  const view = page.locator("[data-view-reminders]");
  await expect(view).toBeVisible();
  await expect(view.locator("[data-reminder-row]")).toHaveCount(1);
  await expect(view.getByRole("link", { name: title })).toBeVisible();
  await expect(view.getByRole("link", { name: task.title })).toHaveCount(0);
  await expect(view.getByRole("link", { name: plain.title })).toHaveCount(0);
  await expect(view).toContainText("At 2026-12-04 · 10:45");
  await expect(view).toContainText("Repeats Weekly");

  const reminderRow = view.locator("[data-reminder-row]").filter({ hasText: title });
  await chooseFormOption(page, reminderRow, `Snooze for ${title}`, "1 day");
  await expect
    .poll(async () => (await readNoteTags(page, reminderId)).includes("snooze/1d"))
    .toBe(true);
});

test("reminder agenda groups urgency and advances recurrence", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const today = new Date();
  const localDay = (date: Date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  const todayTag = localDay(today);
  const tomorrowTag = localDay(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1),
  );

  const overdue = await createNote(
    page.request,
    `Agenda overdue ${stamp}`,
    "Body",
    ["type/reminder", "remind/2020-01-01T09:00"],
  );
  const todayNote = await createNote(
    page.request,
    `Agenda today ${stamp}`,
    "Body",
    ["type/reminder", `remind/${todayTag}`],
  );
  const tomorrow = await createNote(
    page.request,
    `Agenda tomorrow ${stamp}`,
    "Body",
    ["type/reminder", `remind/${tomorrowTag}T09:00`],
  );
  const done = await createNote(
    page.request,
    `Agenda done ${stamp}`,
    "Body",
    [
      "type/reminder",
      "remind/2020-01-01T09:00",
      `completed/${todayTag}T12:00`,
    ],
  );
  const repeating = await createNote(
    page.request,
    `Agenda repeating ${stamp}`,
    "Body",
    ["type/reminder", "remind/2020-01-01T09:00", "recur/daily"],
  );

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Reminders");

  const agenda = page.locator("[data-view-reminders-agenda]");
  await expect(agenda).toBeVisible();
  await expect(agenda.getByRole("heading", { name: "Overdue" })).toBeVisible();
  await expect(agenda.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(agenda.getByRole("heading", { name: "Tomorrow" })).toBeVisible();
  await expect(agenda.getByRole("heading", { name: "Done" })).toBeVisible();
  await expect(agenda.getByRole("link", { name: overdue.title })).toBeVisible();
  await expect(agenda.getByRole("link", { name: todayNote.title })).toBeVisible();
  await expect(agenda.getByRole("link", { name: tomorrow.title })).toBeVisible();
  await expect(agenda.getByRole("link", { name: done.title })).toBeVisible();

  const overdueRow = agenda
    .locator("[data-reminder-row]")
    .filter({ hasText: overdue.title });
  await expect(overdueRow.locator("[data-urgency='overdue']")).toBeVisible();

  const repeatingRow = agenda
    .locator("[data-reminder-row]")
    .filter({ hasText: repeating.title });
  await expect(repeatingRow.locator("[data-urgency='overdue']")).toBeVisible();
  await repeatingRow
    .getByRole("checkbox", { name: `Mark ${repeating.title} done` })
    .click();
  await expect(page.getByRole("alertdialog")).toContainText("next");
  await expect
    .poll(async () => {
      const tags = await readNoteTags(page, repeating.id);
      return (
        tags.some((tag) => tag.startsWith("completed/")) &&
        !tags.includes("remind/2020-01-01T09:00") &&
        tags.some((tag) => tag.startsWith("remind/"))
      );
    })
    .toBe(true);
});

test("title previews sit beside rows in tasks and reminders views", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const task = await createNote(page.request, `Preview task ${stamp}`, "Body", [
    "type/task",
    "status/todo",
    "due/2026-12-05",
  ]);
  const reminder = await createNote(
    page.request,
    `Preview reminder ${stamp}`,
    "Body",
    ["type/reminder", "remind/2026-12-05T09:00"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);

  await chooseView(page, "Tasks");
  const taskRow = page
    .locator("[data-task-row]")
    .filter({ hasText: task.title });
  await expect(taskRow).toBeVisible();
  await expectPreviewBesideTitle(page, taskRow, task.title);

  await chooseView(page, "Reminders");
  const reminderRow = page
    .locator("[data-reminder-row]")
    .filter({ hasText: reminder.title });
  await expect(reminderRow).toBeVisible();
  await expectPreviewBesideTitle(page, reminderRow, reminder.title);
});

test("board status combobox exposes one clear option", async ({ page }) => {
  const stamp = String(Date.now());
  const todo = await createNote(
    page.request,
    `Board status options ${stamp}`,
    "Body",
    ["type/task", "status/todo"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Board");

  const card = page
    .locator('[data-board-column="todo"] [data-board-card]')
    .filter({ hasText: todo.title });
  const status = card.getByRole("combobox", { name: `Status for ${todo.title}` });
  await status.click();

  const panel = page.locator("[data-combobox-panel]");
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("option", { name: "No status", exact: true }),
  ).toHaveCount(1);
  await expect(
    panel.getByRole("option", { name: "To do", exact: true }),
  ).toHaveCount(1);
});

test("board view moves tasks between status columns from the keyboard", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const todo = await createNote(
    page.request,
    `Board todo ${stamp}`,
    "Body",
    ["type/task", "status/todo"],
  );
  await createNote(
    page.request,
    `Board doing ${stamp}`,
    "Body",
    ["type/task", "status/doing"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Board");

  const board = page.locator("[data-view-board]");
  await expect(board).toBeVisible();
  for (const label of ["To do", "In progress", "Done", "Canceled"]) {
    await expect(
      board.getByRole("heading", { name: label, exact: true }),
    ).toBeVisible();
  }

  const todoCard = board
    .locator('[data-board-column="todo"] [data-board-card]')
    .filter({ hasText: todo.title });
  await expect(todoCard).toBeVisible();

  await todoCard
    .getByRole("button", { name: `Edit task properties for ${todo.title}` })
    .click();
  const status = page
    .getByRole("dialog", { name: "Task form" })
    .getByRole("combobox", {
      name: `Status for ${todo.title}`,
    });
  await status.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("[data-combobox-panel]")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect
    .poll(async () =>
      (await readNoteTags(page, todo.id)).includes("status/doing"),
    )
    .toBe(true);

  const doingCard = board
    .locator('[data-board-column="doing"] [data-board-card]')
    .filter({ hasText: todo.title });
  await expect(doingCard).toBeVisible();
  await doingCard
    .getByRole("button", { name: `Move ${todo.title} to next column` })
    .focus();
  await page.keyboard.press("Enter");
  await expect
    .poll(async () =>
      (await readNoteTags(page, todo.id)).includes("status/done"),
    )
    .toBe(true);
  await expect
    .poll(async () =>
      (await readNoteTags(page, todo.id)).some((tag) =>
        tag.startsWith("completed/"),
      ),
    )
    .toBe(true);
  await expect(
    board
      .locator('[data-board-column="done"] [data-board-card]')
      .filter({ hasText: todo.title }),
  ).toBeVisible();
});

test("table view sorts columns and patches task properties inline", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const notebook = await createNotebook(page.request, `Table notebook ${stamp}`);
  const first = await createNote(
    page.request,
    `Table first ${stamp}`,
    "Body",
    ["type/task", "status/todo", "priority/low", "due/2026-12-01", "alpha-tag"],
    notebook.id,
  );
  await createNote(
    page.request,
    `Table second ${stamp}`,
    "Body",
    ["type/task", "status/doing", "priority/high", "due/2026-12-05", "beta-tag"],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Table");

  const table = page.locator("[data-view-table]");
  await expect(table).toBeVisible();
  await expect(table.locator("[data-table-row]")).toHaveCount(2);
  for (const label of ["Title", "Status", "Priority", "Due", "Notebook", "Tags"]) {
    await expect(
      table.getByRole("button", { name: `Sort by ${label}` }),
    ).toBeVisible();
  }

  await table.getByRole("button", { name: "Sort by Due" }).click();
  await expect(
    table.locator("th[aria-sort='ascending']").getByText("Due"),
  ).toBeVisible();
  await expect(table.locator("[data-table-row]").first()).toContainText(
    first.title,
  );

  const row = table
    .locator("[data-table-row]")
    .filter({ hasText: first.title });
  await expect(row).toContainText(notebook.name);
  await expect(row).toContainText("alpha-tag");

  await chooseComboboxOption(
    page,
    row.getByRole("combobox", { name: `Status for ${first.title}` }),
    "In progress",
  );
  await expect
    .poll(async () =>
      (await readNoteTags(page, first.id)).includes("status/doing"),
    )
    .toBe(true);

  await chooseComboboxOption(
    page,
    row.getByRole("combobox", { name: `Priority for ${first.title}` }),
    "High",
  );
  await expect
    .poll(async () =>
      (await readNoteTags(page, first.id)).includes("priority/high"),
    )
    .toBe(true);

  await chooseCalendarDate(
    page,
    row.getByLabel(`Due date for ${first.title}`),
    "2026-12-10",
  );
  await expect
    .poll(async () =>
      (await readNoteTags(page, first.id)).includes("due/2026-12-10"),
    )
    .toBe(true);
});

test("calendar view navigates months and lists notes due on a day", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const localDay = (date: Date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  const now = new Date();
  const todayKey = localDay(now);
  const tomorrowKey = localDay(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  );
  const todayTitle = `Calendar today ${stamp}`;
  const tomorrowTitle = `Calendar tomorrow ${stamp}`;
  await createNote(page.request, todayTitle, "Body", [
    "type/task",
    `due/${todayKey}`,
  ]);
  await createNote(page.request, tomorrowTitle, "Body", [
    "type/task",
    `due/${tomorrowKey}T09:00`,
  ]);

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  await expect(calendar).toBeVisible();
  const heading = calendar.getByRole("heading", { level: 2 });
  await expect(heading).toContainText(
    now.toLocaleString("en-US", { month: "long", year: "numeric" }),
  );

  const todayCell = calendar.locator(
    `[data-calendar-view-day][data-date="${todayKey}"]`,
  );
  await expect(todayCell).toHaveAttribute("data-due-count", "1");
  await expect(calendar.locator("[data-calendar-details]")).toContainText(
    todayTitle,
  );

  await todayCell.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    calendar.locator(`[data-calendar-view-day][data-date="${tomorrowKey}"]`),
  ).toBeFocused();
  await expect(calendar.locator("[data-calendar-details]")).toContainText(
    tomorrowTitle,
  );

  // ArrowRight may already cross into the next month when today is the last
  // day, so derive the expectation from what the calendar currently shows.
  const visibleMonth = (await heading.textContent())?.trim() ?? "";
  const [monthName, yearText] = visibleMonth.split(" ");
  const visibleDate = new Date(`${monthName} 1, ${yearText}`);
  await calendar.getByRole("button", { name: "Next month" }).click();
  const nextMonth = new Date(
    visibleDate.getFullYear(),
    visibleDate.getMonth() + 1,
    1,
  );
  await expect(heading).toContainText(
    nextMonth.toLocaleString("en-US", { month: "long", year: "numeric" }),
  );
  await expect(calendar.locator("[data-calendar-details]")).toContainText(
    "No notes are due on this day.",
  );

  await calendar.getByRole("button", { name: "Previous month" }).click();
  await calendar
    .locator(`[data-calendar-view-day][data-date="${todayKey}"]`)
    .click();
  await expect(calendar.locator("[data-calendar-details]")).toContainText(
    todayTitle,
  );
});

test("calendar hover cards cover grid chips, details rows, and reminders", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const day = [
    new Date().getFullYear(),
    String(new Date().getMonth() + 1).padStart(2, "0"),
    String(new Date().getDate()).padStart(2, "0"),
  ].join("-");
  const notebook = await createNotebook(
    page.request,
    `Calendar hover notebook ${stamp}`,
  );
  const task = await createNote(
    page.request,
    `Calendar hover task ${stamp}`,
    "Task body for the calendar hover card",
    [
      "visible-tag",
      "type/task",
      "status/doing",
      "priority/high",
      `due/${day}`,
    ],
    notebook.id,
  );
  const reminder = await createNote(
    page.request,
    `Calendar hover reminder ${stamp}`,
    "Reminder body for the calendar hover card",
    ["type/reminder", `remind/${day}T08:30`],
  );

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Calendar");

  const calendar = page.locator("[data-view-calendar]");
  const card = page.locator('[data-note-preview-variant="calendar"]');
  await expect(calendar).toBeVisible();

  const taskChip = calendar.locator(
    `[data-calendar-note-chip][data-note-id="${task.id}"]`,
  );
  await expect(taskChip).toBeVisible();
  await taskChip.hover();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("aria-modal", "false");
  await expect(card.locator('[data-note-preview-kind="task"]')).toBeVisible();
  await expect(card.locator("[data-note-preview-context]")).toContainText(
    "Due ",
  );
  await expect(card).toContainText("In progress");
  await expect(card).toContainText("High priority");
  await expect(card).toContainText("#visible-tag");
  await expect(card).toContainText(notebook.name);
  await expect(card).toContainText("Task body for the calendar hover card");
  for (const reserved of [
    "#type/task",
    "#status/doing",
    "#priority/high",
    `due/${day}`,
  ]) {
    await expect(card).not.toContainText(reserved);
  }
  await expect(
    card.getByRole("link", { name: "Open full note" }),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);

  const reminderChip = calendar.locator(
    `[data-calendar-note-chip][data-note-id="${reminder.id}"]`,
  );
  await expect(reminderChip).toBeVisible();
  await expect(
    calendar.locator(`[data-calendar-details-note="${reminder.id}"]`),
  ).toContainText(reminder.title);
  await reminderChip.hover();
  await expect(card).toBeVisible();
  await expect(
    card.locator('[data-note-preview-kind="reminder"]'),
  ).toBeVisible();
  await expect(card.locator("[data-note-preview-context]")).toContainText(
    "Remind ",
  );

  await calendar.getByRole("button", { name: "Next month" }).click();
  await expect(card).toHaveCount(0);
  await calendar.getByRole("button", { name: "Previous month" }).click();
  await calendar
    .locator(`[data-calendar-view-day][data-date="${day}"]`)
    .click();

  const detailsLink = calendar
    .locator(`[data-calendar-details-note="${task.id}"]`)
    .getByRole("link", { name: task.title });
  await detailsLink.focus();
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("aria-modal", "true");
  await calendar
    .locator(`[data-calendar-view-day][data-date="${day}"]`)
    .focus();
  await page.keyboard.press("ArrowRight");
  await expect(card).toHaveCount(0);
});

test("command palette creates notes with a preselected kind", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const taskTitle = `Palette task ${stamp}`;
  const reminderTitle = `Palette reminder ${stamp}`;

  async function createFromPalette(title: string, command: RegExp) {
    const menu = await openNotesMenu(page);
    await menu.getByRole("button", { name: "Open command palette" }).click();
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await palette.getByRole("option", { name: command }).click();

    const editor = page.getByRole("dialog", { name: "Note editor" });
    await expect(editor).toBeVisible();
    await editor.getByLabel("Title").fill(title);
    await editor
      .getByRole("button", { name: /^(Add note|Save changes)$/ })
      .click();
    await expect(editor).toHaveCount(0);

    let id = "";
    await expect
      .poll(async () => {
        const response = await page.request.get("/api/notes", {
          params: { q: title, limit: "50" },
        });
        const data = (await response.json()) as {
          notes: Array<{ id: string; title: string }>;
        };
        id = data.notes.find((note) => note.title === title)?.id ?? "";
        return id;
      })
      .toBeTruthy();
    return id;
  }

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  const taskId = await createFromPalette(taskTitle, /New task/);
  const reminderId = await createFromPalette(reminderTitle, /New reminder/);

  const taskTags = await readNoteTags(page, taskId);
  expect(taskTags).toContain("type/task");
  const reminderTags = await readNoteTags(page, reminderId);
  expect(reminderTags).toContain("type/reminder");
  expect(reminderTags).not.toContain("status/todo");
});

test("bulk kind conversion rewrites kind-owned tags", async ({ page }) => {
  const stamp = String(Date.now());
  const task = await createNote(page.request, `Bulk kind task ${stamp}`, "Body", [
    "visible-tag",
    "type/task",
    "status/doing",
    "priority/high",
    "due/2026-12-01",
  ]);
  const reminder = await createNote(
    page.request,
    `Bulk kind reminder ${stamp}`,
    "Body",
    ["type/reminder", "remind/2026-12-02T09:00", "snooze/1h"],
  );

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await expect(page.getByRole("status").first()).toHaveText("2 notes");

  await page.getByRole("checkbox", { name: `Select ${task.title}` }).check();
  await page
    .getByRole("checkbox", { name: `Select ${reminder.title}` })
    .check();

  const bulkActions = page.getByRole("group", { name: "Bulk actions" });
  await chooseComboboxOption(
    page,
    bulkActions.getByRole("combobox", { name: "Kind for selected notes" }),
    "Note",
  );
  await bulkActions.getByRole("button", { name: "Change kind" }).click();

  await expect
    .poll(async () => {
      const [taskTags, reminderTags] = await Promise.all([
        readNoteTags(page, task.id),
        readNoteTags(page, reminder.id),
      ]);
      return (
        taskTags.includes("type/note") &&
        reminderTags.includes("type/note") &&
        taskTags.includes("visible-tag") &&
        !taskTags.some((tag) =>
          ["type/task", "status/", "priority/", "due/"].some((prefix) =>
            tag.startsWith(prefix),
          ),
        ) &&
        !reminderTags.some((tag) =>
          ["type/reminder", "remind/", "snooze/"].some((prefix) =>
            tag.startsWith(prefix),
          ),
        )
      );
    })
    .toBe(true);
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
  await expect(page.getByRole("status").first()).toHaveText("4 notes");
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
  await expect(view).toContainText("High priority");
  await expect(view).toContainText("Due 2026-11-29");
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
  await inProgressRow
    .getByRole("checkbox", { name: `Mark ${inProgress.title} complete` })
    .focus();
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
      .getByRole("checkbox", {
        name: `Mark ${inProgress.title} not complete`,
      }),
  ).toBeChecked();
  await expect(view).toContainText("Completed");

  const toDoRow = view.locator("[data-task-row]").filter({ hasText: toDo.title });
  await chooseComboboxOption(
    page,
    toDoRow.getByRole("combobox", { name: `Status for ${toDo.title}` }),
    "In progress",
  );
  await expectTaskTag(toDo.id, "status/doing");
  const movedRow = view.locator("[data-task-row]").filter({ hasText: toDo.title });
  await expect(
    movedRow.getByRole("link", { name: toDo.title }),
  ).toBeVisible();
  await chooseComboboxOption(
    page,
    movedRow.getByRole("combobox", { name: `Priority for ${toDo.title}` }),
    "Medium",
  );
  await expectTaskTag(toDo.id, "priority/medium");
  await chooseCalendarDate(
    page,
    movedRow.getByLabel(`Due date for ${toDo.title}`),
    "2026-12-06",
  );
  await expectTaskTag(toDo.id, "due/2026-12-06");

  await expect(view.locator("[data-task-row][draggable]")).toHaveCount(0);
});

test("completed tasks stay visible outside the tasks view", async ({ page }) => {
  const stamp = String(Date.now());
  const title = `Completed task remains ${stamp}`;
  await createNote(page.request, title, "Body", [
    "type/task",
    "status/todo",
    "priority/medium",
  ]);

  await startAt(page, "/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await chooseView(page, "Tasks");

  const view = page.locator("[data-view-tasks]");
  const row = view.locator("[data-task-row]").filter({ hasText: title });
  await expect(row).toBeVisible();
  await row
    .getByRole("checkbox", { name: `Mark ${title} complete` })
    .click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText("No open tasks")).toBeVisible();

  await chooseView(page, "List");
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await expect(
    page.locator("[data-task-summary]").filter({ hasText: "Completed" }),
  ).toBeVisible();

  await page.goto("/notes/trash");
  await expect(page.locator("li").filter({ hasText: title })).toHaveCount(0);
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
  await chooseComboboxOption(
    page,
    dialog.getByRole("combobox", { name: "Sort" }),
    "Title",
  );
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
  await expect(dialog.getByRole("combobox", { name: "Sort" })).toHaveText(
    "Title",
  );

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
  await openNotesMenu(page);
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
  await expect(noteOption).toContainText("In progress");
  await expect(noteOption).not.toContainText("#type/task");
  await expect(noteOption).not.toContainText("#status/doing");
});
