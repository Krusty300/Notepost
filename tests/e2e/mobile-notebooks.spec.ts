import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  createNote,
  createNotebook,
  waitForNotesGrid,
} from "./helpers";

test.use({
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

const VIEWPORTS = [
  { width: 320, height: 700, label: "320px phone" },
  { width: 375, height: 812, label: "375px phone" },
  { width: 390, height: 844, label: "390px phone" },
  { width: 430, height: 932, label: "430px phone" },
  { width: 667, height: 375, label: "667px landscape phone" },
];

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visualScale: window.visualViewport?.scale ?? 1,
  }));

  expect(
    metrics.scrollWidth,
    `${label}: ${JSON.stringify(metrics)}`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.visualScale, label).toBeGreaterThanOrEqual(0.99);
}

async function expectTouchTarget(locator: Locator, label: string) {
  const metrics = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });

  expect(metrics.width, `${label} width`).toBeGreaterThanOrEqual(44);
  expect(metrics.height, `${label} height`).toBeGreaterThanOrEqual(44);
}

async function expectInsideVisualViewport(page: Page, locator: Locator) {
  const visual = await page.evaluate(() => ({
    left: window.visualViewport?.offsetLeft ?? 0,
    top: window.visualViewport?.offsetTop ?? 0,
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  }));
  const box = await locator.boundingBox();

  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(visual.left - 1);
  expect(box!.y).toBeGreaterThanOrEqual(visual.top - 1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(
    visual.left + visual.width + 1,
  );
  expect(box!.y + box!.height).toBeLessThanOrEqual(
    visual.top + visual.height + 1,
  );
}

for (const viewport of VIEWPORTS) {
  test(`notebook controls fit a ${viewport.label}`, async ({ page }) => {
    const stamp = `${Date.now()}-${viewport.width}`;
    const name = `Mobile ${stamp}`;
    const notebook = await createNotebook(page.request, name);
    const note = await createNote(
      page.request,
      `Mobile notebook note ${stamp}`,
      "Body",
      [],
      notebook.id,
    );

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await expectNoHorizontalOverflow(page, viewport.label);

    const chip = page.getByRole("button", {
      name: `Filter by notebook ${name}`,
    });
    await expectTouchTarget(chip, "notebook filter chip");
    await chip.tap();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expectNoHorizontalOverflow(page, `${viewport.label} filtered`);

    const managerTrigger = page.getByRole("button", { name: "Manage notebooks" });
    await expectTouchTarget(managerTrigger, "manage notebooks");
    await managerTrigger.tap();

    const dialog = page.getByRole("dialog", { name: "Manage notebooks" });
    await expect(dialog).toBeVisible();
    await expectInsideVisualViewport(page, dialog);
    await expectNoHorizontalOverflow(page, `${viewport.label} manager`);
    await expect
      .poll(async () =>
        page.evaluate(() => document.body.style.overflow === "hidden"),
      )
      .toBe(true);

    const input = dialog.getByLabel("New notebook");
    const add = dialog.getByRole("button", { name: "Add" });
    await expectTouchTarget(input, "new notebook name");
    await expectTouchTarget(add, "add notebook");

    const secondName = `Mobile new ${stamp}`;
    await input.fill(secondName);
    await add.tap();
    await expect(dialog.locator("li").filter({ hasText: secondName })).toBeVisible();
    await expectNoHorizontalOverflow(page, `${viewport.label} created notebook`);

    await dialog.getByRole("button", { name: "Done" }).tap();
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(async () =>
        page.evaluate(() => document.body.style.overflow !== "hidden"),
      )
      .toBe(true);

    await page.getByRole("button", { name: "New note" }).tap();
    const editorNotebook = page.getByLabel("Notebook", { exact: true });
    await expectTouchTarget(editorNotebook, "editor notebook select");
    await editorNotebook.selectOption(notebook.id);
    await page.getByRole("button", { name: "Collapse editor" }).tap();

    await page
      .getByRole("checkbox", { name: `Select ${note.title}` })
      .check();
    const bulkActions = page.getByRole("group", { name: "Bulk actions" });
    const bulkNotebook = bulkActions.getByRole("combobox", {
      name: "Notebook for selected notes",
    });
    const move = bulkActions.getByRole("button", { name: "Move", exact: true });
    await expectTouchTarget(bulkNotebook, "bulk notebook select");
    await expectTouchTarget(move, "bulk move");
    await expectNoHorizontalOverflow(page, `${viewport.label} bulk actions`);
  });
}
