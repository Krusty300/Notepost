import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import {
  createNote,
  createNotebook,
  openFilterMenu,
  openNoteActions,
  openNoteProperties,
  openNotesMenu,
  waitForNotesGrid,
} from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();

  const summary = results.violations
    .map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)
    .join(", ");

  expect(results.violations, `${label} — ${summary}`).toEqual([]);
}

async function openWorkspaceView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

test.describe("public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of ["/", "/login", "/register"]) {
    test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(route);
      await expectNoViolations(page, route);
    });

    test(`${route} uses the deep near-black dark canvas`, async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("theme", "dark"));
      await page.goto(route);
      await expect(page.locator("html")).toHaveClass(/dark/);

      const bodyBackground = await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      );
      expect(bodyBackground).toBe("rgb(5, 5, 5)");

      await expectNoViolations(page, `${route} dark`);
    });
  }
});

test.describe("authenticated pages", () => {
  test("/notes has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await expectNoViolations(page, "/notes");
  });

  test("/settings has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/settings");
    await expectNoViolations(page, "/settings");
  });

  test("/notes/trash has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes/trash");
    await expectNoViolations(page, "/notes/trash");
  });

  test("the note history dialog has no WCAG A/AA violations", async ({ page }) => {
    const note = await createNote(page.request, `A11y history ${Date.now()}`);
    await page.goto(`/notes/${note.id}`);
    const menu = await openNoteActions(page);
    await menu
      .getByRole("button", { name: `Version history for ${note.title}` })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Version history" }),
    ).toBeVisible();
    await expectNoViolations(page, "note history dialog");
  });

  test("the command palette has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `Palette a11y ${Date.now()}`, "Body");

    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openNotesMenu(page);
    await page.getByRole("button", { name: "Open command palette" }).click();
    await expect(
      page.getByRole("dialog", { name: "Command palette" }),
    ).toBeVisible();
    await expectNoViolations(page, "command palette");
  });

  test("the header actions popover has no WCAG A/AA violations", async ({
    page,
  }) => {
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openNotesMenu(page);
    await expectNoViolations(page, "header actions popover");
  });

  test("the filter menu has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openFilterMenu(page);
    await expectNoViolations(page, "filter menu");
  });

  test("the note actions menu has no WCAG A/AA violations", async ({ page }) => {
    const note = await createNote(page.request, `A11y actions ${Date.now()}`);
    await page.goto(`/notes/${note.id}`);
    await openNoteActions(page);
    await expectNoViolations(page, "note actions menu");
  });

  test("the card actions menu has no WCAG A/AA violations", async ({ page }) => {
    const title = `A11y card actions ${Date.now()}`;
    await createNote(page.request, title, "Body");
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page
      .getByRole("button", { name: `Show actions for ${title}` })
      .click();
    const menu = page.getByRole("menu", { name: `Actions for ${title}` });
    await expect(menu).toBeVisible();
    await expectNoViolations(page, "card actions menu");
  });

  test("the view switcher has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Change view" }).click();
    const dialog = page.getByRole("dialog", { name: "Views" });
    await expect(dialog).toBeVisible();
    await expectNoViolations(page, "view switcher");

    await dialog.getByRole("combobox", { name: "Sort" }).click();
    await expect(page.locator("[data-combobox-panel]")).toBeVisible();
    await expectNoViolations(page, "view switcher sort combobox");
  });

  test("/notes/tags has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y tags ${Date.now()}`, "Body", [
      "a11y-tag",
    ]);
    await page.goto("/notes/tags");
    await expect(page.getByRole("heading", { name: "Manage tags" })).toBeVisible();
    await expectNoViolations(page, "/notes/tags");
  });

  test("the tag form dialog has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes/tags");
    await page.getByRole("button", { name: "New tag" }).click();
    const dialog = page.getByRole("dialog", { name: "New tag" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Tag name")).toBeFocused();
    await expectNoViolations(page, "tag form dialog");
  });

  test("the tag merge form has no WCAG A/AA violations", async ({ page }) => {
    const stamp = String(Date.now());
    await createNote(page.request, `A11y merge ${stamp}`, "Body", [
      `merge-a-${stamp}`,
      `merge-b-${stamp}`,
    ]);
    await page.goto("/notes/tags");
    await page
      .getByRole("button", { name: `Merge tag merge-a-${stamp}` })
      .click();
    const dialog = page.getByRole("dialog", { name: "Merge tags" });
    await expect(dialog).toBeVisible();
    await expectNoViolations(page, "tag merge form");
  });

  test("the delete tag confirmation has no WCAG A/AA violations", async ({
    page,
  }) => {
    const stamp = String(Date.now());
    await createNote(page.request, `A11y delete tag ${stamp}`, "Body", [
      `delete-tag-${stamp}`,
    ]);
    await page.goto("/notes/tags");
    await page
      .getByRole("button", { name: `Delete tag delete-tag-${stamp}` })
      .click();
    const dialog = page.getByRole("alertdialog", { name: "Delete tag" });
    await expect(dialog).toBeVisible();
    await expectNoViolations(page, "delete tag confirmation");
  });

  test("/notes/notebooks has no WCAG A/AA violations", async ({ page }) => {
    await createNotebook(page.request, `A11y notebook ${Date.now()}`);
    await page.goto("/notes/notebooks");
    await expect(
      page.getByRole("heading", { name: "Manage notebooks" }),
    ).toBeVisible();
    await expectNoViolations(page, "/notes/notebooks");
  });

  test("the notebook form dialog has no WCAG A/AA violations", async ({
    page,
  }) => {
    await page.goto("/notes/notebooks");
    await page.getByRole("button", { name: "New notebook" }).click();
    const dialog = page.getByRole("dialog", { name: "New notebook" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Notebook name")).toBeFocused();
    await expectNoViolations(page, "notebook form dialog");
  });

  test("the delete notebook confirmation has no WCAG A/AA violations", async ({
    page,
  }) => {
    const name = `A11y delete notebook ${Date.now()}`;
    await createNotebook(page.request, name);
    await page.goto("/notes/notebooks");
    await page.getByRole("button", { name: `Delete notebook ${name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: "Delete notebook" });
    await expect(dialog).toBeVisible();
    await expectNoViolations(page, "delete notebook confirmation");
  });

  test("the note property panel has no WCAG A/AA violations", async ({
    page,
  }) => {
    const note = await createNote(page.request, `A11y properties ${Date.now()}`, "Body", [
      "type/task",
      "status/doing",
      "priority/high",
    ]);
    await page.goto(`/notes/${note.id}`);
    await openNoteProperties(page);
    await expectNoViolations(page, "note property panel");
  });

  test("the task form popover has no WCAG A/AA violations", async ({
    page,
  }) => {
    const note = await createNote(
      page.request,
      `A11y task form popover ${Date.now()}`,
      "Body",
      ["type/task", "status/doing", "priority/high"],
    );
    await page.goto(`/notes/${note.id}`);
    const panel = await openNoteProperties(page);
    const trigger = panel.locator("[data-task-form-toggle]");
    await expect(trigger).toHaveText("Open task form");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expectNoViolations(page, "collapsed task form");

    await trigger.click();
    const popover = page.getByRole("dialog", { name: "Task form" });
    await expect(popover).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(popover.getByLabel("Status")).toBeVisible();
    await expectNoViolations(page, "task form popover");

    await popover.getByRole("combobox", { name: "Status" }).click();
    await expect(page.locator("[data-combobox-panel]")).toBeVisible();
    await expectNoViolations(page, "task form combobox");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-combobox-panel]")).toHaveCount(0);
    await expect(popover).toBeVisible();
  });

  test("the reminder form popover has no WCAG A/AA violations", async ({
    page,
  }) => {
    const note = await createNote(
      page.request,
      `A11y reminder form ${Date.now()}`,
      "Body",
      ["type/reminder", "remind/2026-11-30T09:00"],
    );
    await page.goto(`/notes/${note.id}`);
    const panel = await openNoteProperties(page);
    const trigger = panel.locator("[data-reminder-form-toggle]");
    await expect(trigger).toHaveText("Open reminder form");
    await expectNoViolations(page, "collapsed reminder form");

    await trigger.click();
    const popover = page.getByRole("dialog", { name: "Reminder form" });
    await expect(popover).toBeVisible();
    await expect(popover.getByLabel("Reminder date")).toBeVisible();
    await expect(popover.getByRole("combobox", { name: "Status" })).toHaveCount(
      0,
    );
    await expectNoViolations(page, "reminder form popover");
  });

  test("a standalone note hides task and reminder controls", async ({
    page,
  }) => {
    const note = await createNote(
      page.request,
      `A11y plain kind ${Date.now()}`,
      "Body",
      ["type/note", "status/doing", "remind/2026-11-30T09:00"],
    );
    await page.goto(`/notes/${note.id}`);
    const panel = await openNoteProperties(page);
    await expect(panel.getByRole("combobox", { name: "Kind" })).toHaveText(
      "Note",
    );
    await expect(panel.locator("[data-task-summary]")).toHaveCount(0);
    await expect(panel.locator("[data-task-form-toggle]")).toHaveCount(0);
    await expect(panel.locator("[data-reminder-form-toggle]")).toHaveCount(0);
    await expectNoViolations(page, "standalone note properties");
  });

  test("the custom calendar popover has no WCAG A/AA violations", async ({
    page,
  }) => {
    const note = await createNote(
      page.request,
      `A11y calendar ${Date.now()}`,
      "Body",
      ["type/task", "due/2026-11-30T09:00"],
    );
    await page.goto(`/notes/${note.id}`);
    const panel = await openNoteProperties(page);
    await panel.locator("[data-task-form-toggle]").click();

    const form = page.getByRole("dialog", { name: "Task form" });
    await expect(form).toBeVisible();

    await form.getByLabel("Due date").click();
    const calendar = page.locator("[data-calendar-panel]");
    await expect(calendar).toBeVisible();
    await expectNoViolations(page, "calendar popover");
    await page.keyboard.press("Escape");
    await expect(calendar).toHaveCount(0);
    await expect(form).toBeVisible();

    await form.getByLabel("Due time").click();
    await expect(calendar).toBeVisible();
    await expectNoViolations(page, "time popover");
    await page.keyboard.press("Escape");
    await expect(calendar).toHaveCount(0);
    await expect(form).toBeVisible();
  });

  test("the shared combobox has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y combobox ${Date.now()}`, "Body");
    await page.goto("/notes");
    await page.getByRole("button", { name: "New note" }).click();

    const editor = page.getByRole("dialog", { name: "Note editor" });
    const notebook = editor.getByRole("combobox", {
      name: "Notebook",
      exact: true,
    });
    await notebook.click();
    await expect(page.locator("[data-combobox-panel]")).toBeVisible();
    await expectNoViolations(page, "shared combobox");
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-combobox-panel]")).toHaveCount(0);
    await expect(editor).toBeVisible();
  });

  test("the tasks view has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y tasks ${Date.now()}`, "Body", [
      "type/task",
      "status/todo",
      "priority/high",
      "due/2026-11-30",
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Change view" }).click();
    await page
      .getByRole("dialog", { name: "Views" })
      .getByRole("radio", { name: "Tasks view" })
      .click();
    await expect(page.locator("[data-view-tasks]")).toBeVisible();
    await expectNoViolations(page, "tasks view");
  });

  test("the board view has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y board ${Date.now()}`, "Body", [
      "type/task",
      "status/todo",
      "priority/high",
      "due/2026-12-01",
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openWorkspaceView(page, "Board");
    await expect(page.locator("[data-view-board]")).toBeVisible();
    await expectNoViolations(page, "board view");
  });

  test("the table view has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y table ${Date.now()}`, "Body", [
      "type/task",
      "status/doing",
      "priority/low",
      "due/2026-12-02",
      "visible-tag",
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openWorkspaceView(page, "Table");
    await expect(page.locator("[data-view-table]")).toBeVisible();
    await expectNoViolations(page, "table view");
  });

  test("the calendar view has no WCAG A/AA violations", async ({ page }) => {
    const now = new Date();
    const day = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      "15",
    ].join("-");
    await createNote(page.request, `A11y calendar ${Date.now()}`, "Body", [
      "type/task",
      `due/${day}`,
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openWorkspaceView(page, "Calendar");
    await expect(page.locator("[data-view-calendar]")).toBeVisible();
    await expectNoViolations(page, "calendar view");
  });

  test("the open calendar hover card has no WCAG A/AA violations", async ({
    page,
  }) => {
    const now = new Date();
    const day = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
    await createNote(page.request, `A11y hover card ${Date.now()}`, "Body", [
      "type/task",
      `due/${day}`,
      "visible-tag",
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await openWorkspaceView(page, "Calendar");

    const chip = page
      .locator("[data-view-calendar]")
      .locator("[data-calendar-note-chip]")
      .first();
    await expect(chip).toBeVisible();
    await chip.hover();
    await expect(
      page.locator('[data-note-preview-variant="calendar"]'),
    ).toBeVisible();
    await expectNoViolations(page, "calendar hover card");
  });
});

test.describe("calendar hover card under reduced motion and high contrast", () => {
  test.use({ reducedMotion: "reduce" });

  test("the open card has no WCAG A/AA violations", async ({ page }) => {
    const now = new Date();
    const day = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
    await createNote(
      page.request,
      `A11y contrast hover card ${Date.now()}`,
      "Body",
      ["type/reminder", `remind/${day}T08:30`],
    );
    await page.goto("/notes");
    await page.evaluate(() => localStorage.setItem("notes-contrast", "high"));
    await page.reload();
    await waitForNotesGrid(page);
    await openWorkspaceView(page, "Calendar");

    const chip = page
      .locator("[data-view-calendar]")
      .locator("[data-calendar-note-chip]")
      .first();
    await expect(chip).toBeVisible();
    await chip.hover();
    await expect(
      page.locator('[data-note-preview-variant="calendar"]'),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute(
      "data-contrast",
      "high",
    );
    await expectNoViolations(
      page,
      "calendar hover card with reduced motion and high contrast",
    );
  });
});
