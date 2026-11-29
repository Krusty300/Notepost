import { test, expect, type Page } from "@playwright/test";

import { createNote, openNoteProperties } from "./helpers";

async function createTaskNote(page: Page, title: string) {
  return createNote(page.request, title, "Body", [
    "type/task",
    "status/doing",
    "priority/high",
    "due/2026-12-03",
  ]);
}

test("task form from properties fits a 320px phone and stays above the dialog", async ({
  page,
}) => {
  const note = await createTaskNote(page, `Mobile task form ${Date.now()}`);
  await page.goto(`/notes/${note.id}`);

  const panel = await openNoteProperties(page);
  await expect(panel).toBeVisible();
  await panel.locator("[data-task-form-toggle]").click();

  const form = page.locator("[data-task-form-popover]");
  await expect(form).toBeVisible();

  const layout = await form.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const statusTrigger = element.querySelector<HTMLElement>(
      "[data-combobox-trigger]",
    );
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      z: Number(getComputedStyle(element).zIndex),
      statusWidth: statusTrigger?.offsetWidth ?? 0,
      statusHeight: statusTrigger?.offsetHeight ?? 0,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.left).toBeGreaterThanOrEqual(-1);
  expect(layout.right).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.statusWidth).toBeGreaterThanOrEqual(200);
  expect(layout.statusHeight).toBeGreaterThanOrEqual(44);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);

  const dialogLayout = await page
    .locator("[data-note-properties-dialog]")
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        height: Math.round(rect.height),
        maxHeight: Number.parseFloat(getComputedStyle(element).maxHeight),
      };
    });
  expect(dialogLayout.height).toBeLessThanOrEqual(dialogLayout.maxHeight + 1);

  await expect(form.getByRole("combobox", { name: "Status" })).toHaveText(
    "In progress",
  );
  await form.getByLabel("Due date").tap();
  const calendar = page.locator("[data-calendar-panel]");
  await expect(calendar).toBeVisible();
  const calendarLayout = await calendar.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(calendarLayout.left).toBeGreaterThanOrEqual(-1);
  expect(calendarLayout.right).toBeLessThanOrEqual(
    calendarLayout.clientWidth + 1,
  );
  expect(calendarLayout.scrollWidth).toBeLessThanOrEqual(
    calendarLayout.clientWidth + 1,
  );

  await page.keyboard.press("Escape");
  await expect(calendar).toHaveCount(0);
  await expect(form).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(form).toHaveCount(0);
  const afterClose = await page.evaluate(() => ({
    dialog: !!document.querySelector("[data-note-properties-dialog]"),
    toggle: !!document.querySelector("[data-task-form-toggle]"),
    focus: document.activeElement?.getAttribute("aria-label") ||
      document.activeElement?.textContent?.trim().slice(0, 40) ||
      document.activeElement?.tagName,
  }));
  expect(afterClose, JSON.stringify(afterClose)).toEqual({
    dialog: true,
    toggle: true,
    focus: "Open task form",
  });
});

test("the inline task form sits directly under the properties header", async ({
  page,
}) => {
  const note = await createTaskNote(page, `Task form spacing ${Date.now()}`);
  await page.goto(`/notes/${note.id}`);

  const panel = await openNoteProperties(page);
  await panel.locator("[data-task-form-toggle]").click();
  const form = page.locator("[data-task-form-popover]");
  await expect(form).toBeVisible();

  const layout = await panel.evaluate((section) => {
    const toggle = section.querySelector<HTMLElement>("[data-task-form-toggle]");
    const taskForm = section.querySelector<HTMLElement>(
      "[data-task-form-popover]",
    );
    const titleInput = section.querySelector<HTMLElement>(
      "input[id$='-title']",
    );
    const rect = (element: Element) => element.getBoundingClientRect();
    return {
      inside: Boolean(taskForm && section.contains(taskForm)),
      gap:
        toggle && taskForm
          ? Math.round(rect(taskForm).top - rect(toggle).bottom)
          : -1,
      beforeFields: Boolean(
        taskForm && titleInput && rect(taskForm).bottom <= rect(titleInput).top,
      ),
      noHorizontalOverflow: section.scrollWidth <= section.clientWidth + 1,
      formWidth: taskForm ? Math.round(rect(taskForm).width) : 0,
      sectionWidth: Math.round(rect(section).width),
    };
  });

  expect(layout.inside).toBe(true);
  expect(layout.gap).toBeGreaterThanOrEqual(4);
  expect(layout.beforeFields).toBe(true);
  expect(layout.noHorizontalOverflow).toBe(true);
  expect(layout.formWidth).toBeLessThanOrEqual(layout.sectionWidth);
});

test("reminder form from properties fits a 320px phone", async ({ page }) => {
  const note = await createNote(
    page.request,
    `Mobile reminder form ${Date.now()}`,
    "Body",
    ["type/reminder", "remind/2026-12-04T10:30"],
  );
  await page.goto(`/notes/${note.id}`);

  const panel = await openNoteProperties(page);
  await panel.locator("[data-reminder-form-toggle]").click();

  const form = page.locator("[data-reminder-form-popover]");
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Reminder date")).toBeVisible();
  await expect(form.getByRole("combobox", { name: "Status" })).toHaveCount(0);

  const layout = await form.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.left).toBeGreaterThanOrEqual(-1);
  expect(layout.right).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
});
