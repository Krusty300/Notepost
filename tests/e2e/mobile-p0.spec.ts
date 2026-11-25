import { expect, test } from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid } from "./helpers";

test.use({
  viewport: { width: 320, height: 700 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

test("notes header and grid fit a 320px phone", async ({ page }) => {
  const stamp = Date.now();
  await createNote(page.request, `Mobile header ${stamp} A`, "Body");
  await createNote(page.request, `Mobile header ${stamp} B`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visualScale: window.visualViewport?.scale ?? 1,
    cardsInFirstRow:
      document
        .querySelector("[data-index]")
        ?.querySelectorAll('[data-slot="card"]').length ?? 0,
  }));

  expect(metrics.scrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(
    metrics.clientWidth + 1,
  );
  expect(metrics.visualScale).toBeGreaterThanOrEqual(0.99);
  expect(metrics.cardsInFirstRow).toBe(1);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("card selection uses a large target without opening actions", async ({
  page,
}) => {
  const title = `Mobile selection ${Date.now()}`;
  await createNote(page.request, title, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const label = page.locator("[data-note-card-select]").first();
  const target = await label.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });

  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);

  const checkbox = label.getByRole("checkbox");
  await checkbox.tap();
  await expect(checkbox).toBeChecked();
  await expect(page.locator("[data-note-card-actions]")).toHaveCount(0);
});

test("image remove controls stay visible on touch devices", async ({
  page,
}) => {
  const image = await uploadImage(page.request);
  const title = `Mobile image ${Date.now()}`;
  const note = await createNote(
    page.request,
    title,
    `![pixel](/api/images/${image.id})`,
  );

  await page.goto(`/notes/${note.id}`);
  const detailRemove = page.getByRole("button", {
    name: "Remove image from note",
  });
  const detailMetrics = await detailRemove.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      opacity: style.opacity,
      height: Math.round(element.getBoundingClientRect().height),
    };
  });
  expect(detailMetrics.opacity).toBe("1");
  expect(detailMetrics.height).toBeGreaterThanOrEqual(44);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page
    .getByRole("button", { name: `Show actions for ${title}` })
    .first()
    .tap();
  const dialog = page.getByRole("dialog", { name: `Actions for ${title}` });
  await dialog.getByRole("button", { name: "Edit" }).tap();
  await expect(page.locator("[data-note-editor]")).toBeVisible();

  const editorRemove = page.getByRole("button", {
    name: "Remove attached image",
  });
  const editorMetrics = await editorRemove.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      opacity: style.opacity,
      height: Math.round(element.getBoundingClientRect().height),
    };
  });
  expect(editorMetrics.opacity).toBe("1");
  expect(editorMetrics.height).toBeGreaterThanOrEqual(44);
});

test.describe("signed-out auth header", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("auth routes fit a 320px phone", async ({ page }) => {
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      const metrics = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        visualScale: window.visualViewport?.scale ?? 1,
      }));

      expect(
        metrics.scrollWidth,
        `${path}: ${JSON.stringify(metrics)}`,
      ).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.visualScale).toBeGreaterThanOrEqual(0.99);
    }
  });
});
