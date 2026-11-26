import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { createNote, createNotebook, waitForNotesGrid } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();

  const summary = results.violations
    .map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)
    .join(", ");

  expect(results.violations, `${label} — ${summary}`).toEqual([]);
}

test.describe("public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of ["/", "/login", "/register"]) {
    test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(route);
      await expectNoViolations(page, route);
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
    await page
      .getByRole("button", { name: `Version history for ${note.title}` })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Version history" }),
    ).toBeVisible();
    await expectNoViolations(page, "note history dialog");
  });

  test("the command palette has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Open command palette" }).click();
    await expect(
      page.getByRole("dialog", { name: "Command palette" }),
    ).toBeVisible();
    await expectNoViolations(page, "command palette");
  });

  test("the view switcher has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Change view" }).click();
    await expect(page.getByRole("dialog", { name: "Views" })).toBeVisible();
    await expectNoViolations(page, "view switcher");
  });

  test("the tag manager has no WCAG A/AA violations", async ({ page }) => {
    await createNote(page.request, `A11y tags ${Date.now()}`, "Body", [
      "a11y-tag",
    ]);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Manage tags" }).click();
    await expect(page.getByRole("dialog", { name: "Manage tags" })).toBeVisible();
    await expectNoViolations(page, "tag manager");
  });

  test("the notebook manager has no WCAG A/AA violations", async ({ page }) => {
    await createNotebook(page.request, `A11y notebook ${Date.now()}`);
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "Manage notebooks" }).click();
    await expect(
      page.getByRole("dialog", { name: "Manage notebooks" }),
    ).toBeVisible();
    await expectNoViolations(page, "notebook manager");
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
    await expect(page.locator("[data-note-properties]")).toBeVisible();
    await expectNoViolations(page, "note property panel");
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
});
