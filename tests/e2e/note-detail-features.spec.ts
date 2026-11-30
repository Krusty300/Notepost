import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  createNotebook,
  openNoteActions,
  openNoteProperties,
  waitForNotesGrid,
  type CreatedNote,
} from "./helpers";

type StoredNote = CreatedNote & { updatedAt: string };

async function readNote(page: Page, id: string): Promise<StoredNote> {
  const response = await page.request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as StoredNote;
}

async function openPanel(page: Page, title: string) {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await page.getByRole("link", { name: title, exact: true }).click();

  const panel = page.locator("[data-note-detail-panel]");
  await expect(panel).toBeVisible();
  return panel;
}

test("properties edit title, notebook, tags, and pin state", async ({ page }) => {
  const stamp = String(Date.now());
  const notebook = await createNotebook(page.request, `Properties notebook ${stamp}`);
  const note = await createNote(page.request, `Properties seed ${stamp}`, "Body", [
    "work",
    "type/task",
    "status/todo",
  ]);
  const renamed = `Properties renamed ${stamp}`;

  await page.goto(`/notes/${note.id}`);
  const panel = await openNoteProperties(page);

  const title = panel.getByRole("textbox", { name: "Title" });
  await title.fill(renamed);
  await title.press("Enter");
  await expect(
    page.getByRole("heading", { name: renamed, level: 1 }),
  ).toBeVisible();

  await chooseComboboxOption(
    page,
    panel.getByRole("combobox", { name: "Notebook" }),
    notebook.name,
  );
  await expect(page.getByText(notebook.name, { exact: true }).first()).toBeVisible();

  const addTags = panel.getByRole("textbox", { name: "Add tags" });
  await addTags.fill("urgent");
  await addTags.press("Enter");
  await expect(
    panel.getByRole("button", { name: "Remove tag urgent" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Remove tag urgent" }).click();
  await expect(
    panel.getByRole("button", { name: "Remove tag urgent" }),
  ).toHaveCount(0);

  await panel.getByRole("button", { name: "Pin note" }).click();
  await expect(page.getByText("Pinned", { exact: true }).first()).toBeVisible();

  const saved = await readNote(page, note.id);
  expect(saved.title).toBe(renamed);
  expect(saved.notebookId).toBe(notebook.id);
  expect(saved.pinned).toBe(true);
  expect(saved.tags).toContain("work");
  expect(saved.tags).not.toContain("urgent");
});

test("contents navigate by heading and find closes without closing the panel", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Reading tools ${stamp}`,
    [
      "# First section",
      ...Array.from({ length: 30 }, (_, index) => `filler paragraph ${index + 1}`),
      "needle one",
      "## Second section",
      "needle two",
      ...Array.from({ length: 30 }, (_, index) => `tail paragraph ${index + 1}`),
    ].join("\n\n"),
  );

  const panel = await openPanel(page, note.title);
  await panel.getByRole("button", { name: "Contents", exact: true }).click();
  const toc = panel.locator("[data-note-detail-toc]");
  await expect(toc.getByRole("button", { name: "Second section" })).toBeVisible();
  await toc.getByRole("button", { name: "Second section" }).click();

  const heading = panel.locator("#note-heading-second-section");
  await expect(heading).toBeVisible();
  await expect
    .poll(() => heading.evaluate((element) => element.getBoundingClientRect().top))
    .toBeLessThan(400);

  await panel.getByRole("button", { name: "Find in note", exact: true }).click();
  const find = panel.getByRole("textbox", { name: "Find in note" });
  await find.fill("needle");
  await expect(panel.locator("mark.note-find-match")).toHaveCount(2);
  await find.press("Enter");
  await expect(find).toBeFocused();

  await find.press("Escape");
  await expect(find).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Find in note", exact: true }),
  ).toBeFocused();
});

test("badges open their property field and quick actions export a calendar event", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `Badge actions ${stamp}`;
  const note = await createNote(page.request, title, "Body", [
    "type/task",
    "status/todo",
    "priority/high",
    "due/2026-12-03",
  ]);

  await page.goto(`/notes/${note.id}`);
  await page.locator('[data-task-badge="priority"]').click();

  const properties = page.locator("[data-note-properties-dialog]");
  await expect(properties).toBeVisible();
  const priorityField = properties.locator('[data-task-property-field="priority"]');
  await expect(priorityField).toBeVisible();
  await expect
    .poll(() =>
      priorityField.evaluate((element) => element.contains(document.activeElement)),
    )
    .toBe(true);
  await properties.getByRole("button", { name: "Close properties" }).click();

  await page.locator("[data-note-quick-done]").click();
  await expect
    .poll(async () => (await readNote(page, note.id)).tags.includes("status/done"))
    .toBe(true);

  await page.locator("[data-note-quick-snooze]").click();
  await expect
    .poll(async () => (await readNote(page, note.id)).tags.includes("snooze/1d"))
    .toBe(true);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("[data-note-add-calendar]").click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.ics$/);
  const path = await download.path();
  const ics = path ? await readFile(path, "utf8") : "";
  expect(ics).toContain(`SUMMARY:${title}`);
  expect(ics).toContain("DTSTART;VALUE=DATE:20261203");
});

test("snooze presets live in the task form, not inline detail actions", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Snooze placement ${stamp}`, "Body", [
    "type/task",
    "status/todo",
  ]);
  const panel = await openPanel(page, note.title);

  await expect(panel.locator("[data-note-quick-snooze]")).toBeVisible();
  await expect(page.locator("[data-note-snooze-presets]")).toHaveCount(0);

  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: /^Properties\b/ }).click();
  const dialog = page.locator("[data-note-properties-dialog]");
  await expect(dialog).toBeVisible();
  const properties = dialog.locator("[data-note-properties]");
  await properties.getByRole("button", { name: "Open task form" }).click();
  await chooseComboboxOption(
    page,
    properties.getByRole("combobox", { name: "Snooze" }),
    "15 minutes",
  );
  await expect
    .poll(async () => (await readNote(page, note.id)).tags.includes("snooze/15m"))
    .toBe(true);
});

test("checklist toggles support undo and reject stale writes", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Checklist ${stamp}`,
    "- [ ] first\n- [ ] second",
  );

  await page.goto(`/notes/${note.id}`);
  const first = page.locator('[data-checklist-line="1"]');
  await expect(first).not.toBeChecked();

  await first.click();
  await expect(first).toBeChecked();
  await expect(page.locator("[data-note-checklist-undo]")).toBeVisible();
  await page
    .locator("[data-note-checklist-undo]")
    .getByRole("button", { name: "Undo" })
    .click();
  await expect(first).not.toBeChecked();
  await expect(page.locator("[data-note-checklist-undo]")).toHaveCount(0);

  const external = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "- [ ] first\n- [ ] externally edited" },
  });
  expect(external.ok(), await external.text()).toBeTruthy();

  await first.click();
  await expect(page.locator('p[role="alert"]')).toContainText(
    "This note changed since you opened it.",
  );
  await expect(first).not.toBeChecked();
});
