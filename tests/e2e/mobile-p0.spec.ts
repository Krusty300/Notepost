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
  await expect(detailRemove).toBeVisible();
  await expect
    .poll(async () => {
      const metrics = await detailRemove.evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        height: Math.round(element.getBoundingClientRect().height),
      }));
      return metrics.opacity === "1" && metrics.height >= 44;
    })
    .toBe(true);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await expect(page.getByRole("status").first()).toHaveText("1 note");
  const actionsTrigger = page
    .getByRole("button", { name: `Show actions for ${title}` })
    .first();
  await expect(actionsTrigger).toBeVisible();
  await actionsTrigger.tap();
  const dialog = page.getByRole("dialog", { name: `Actions for ${title}` });
  await dialog.getByRole("button", { name: "Edit" }).tap();
  await expect(page.locator("[data-note-editor]")).toBeVisible();

  const editorRemove = page.getByRole("button", {
    name: "Remove attached image",
  });
  await expect(editorRemove).toBeVisible();
  await expect
    .poll(async () => {
      const metrics = await editorRemove.evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        height: Math.round(element.getBoundingClientRect().height),
      }));
      return metrics.opacity === "1" && metrics.height >= 44;
    })
    .toBe(true);
});

test("safe-area viewport and dialogs fit the visible phone area", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const viewportContent = await page
    .locator('meta[name="viewport"]')
    .getAttribute("content");
  expect(viewportContent).toContain("viewport-fit=cover");

  await page.getByRole("button", { name: "Open command palette" }).tap();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();

  const paletteState = await page.evaluate(() => {
    const element = document.querySelector("[data-command-palette]");
    const rect = element?.getBoundingClientRect();
    const viewport = window.visualViewport;
    return {
      bodyOverflow: document.body.style.overflow,
      rect: rect ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } : null,
      viewport: viewport
        ? {
            top: viewport.offsetTop,
            bottom: viewport.offsetTop + viewport.height,
            left: viewport.offsetLeft,
            right: viewport.offsetLeft + viewport.width,
          }
        : null,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });

  expect(paletteState.bodyOverflow).toBe("hidden");
  expect(paletteState.rect).not.toBeNull();
  expect(paletteState.viewport).not.toBeNull();
  expect(paletteState.rect!.top).toBeGreaterThanOrEqual(paletteState.viewport!.top - 1);
  expect(paletteState.rect!.bottom).toBeLessThanOrEqual(paletteState.viewport!.bottom + 1);
  expect(paletteState.rect!.left).toBeGreaterThanOrEqual(paletteState.viewport!.left - 1);
  expect(paletteState.rect!.right).toBeLessThanOrEqual(paletteState.viewport!.right + 1);
  expect(paletteState.scrollWidth).toBeLessThanOrEqual(paletteState.clientWidth + 1);

  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("dialogs follow a shrunk visual viewport", async ({ page, browserName }) => {
  test.skip(
    browserName === "webkit",
    "WebKit is exercised with real device metrics in the other mobile tests.",
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.evaluate(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    Object.defineProperty(viewport, "height", { configurable: true, value: 420 });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 80 });
    viewport.dispatchEvent(new Event("resize"));
  });

  await page.getByRole("button", { name: "Open command palette" }).tap();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();

  const box = await palette.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(79);
  expect(box!.y + box!.height).toBeLessThanOrEqual(501);
});

test("filter chips scroll without widening the page", async ({ page }) => {
  const stamp = Date.now();
  const tags = Array.from({ length: 10 }, (_, index) => `chip-${stamp}-${index}`);
  await createNote(page.request, `Mobile chips ${stamp}`, "Body", tags);
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const group = page.getByRole("group", { name: "Filter notes" });
  const metrics = await group.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(metrics.clientHeight).toBeLessThanOrEqual(128);
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

  const lastTag = group.getByRole("button", { name: `Filter by tag ${tags[9]}` });
  await lastTag.tap();
  await expect(lastTag).toHaveAttribute("aria-pressed", "true");

  const pageMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);
});

test("note action toolbar and metadata fit a phone", async ({ page }) => {
  const title = `Mobile toolbar ${Date.now()}`;
  const note = await createNote(page.request, title, "Body");
  await page.goto(`/notes/${note.id}`);

  const toolbar = page.getByRole("toolbar", { name: "Note actions" });
  const toolbarMetrics = await toolbar.evaluate((element) => ({
    width: Math.round(element.getBoundingClientRect().width),
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(toolbarMetrics.width).toBeLessThanOrEqual(320);
  expect(toolbarMetrics.scrollWidth).toBeGreaterThanOrEqual(toolbarMetrics.clientWidth);

  await toolbar.getByRole("button", { name: "Pin", exact: true }).tap();
  await expect(
    toolbar.getByRole("button", { name: "Unpin", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  const dates = page.locator("[data-note-date]");
  await expect(dates).toHaveCount(2);
  await expect(dates.first()).toContainText(String(new Date().getFullYear()));

  const pageMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);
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
