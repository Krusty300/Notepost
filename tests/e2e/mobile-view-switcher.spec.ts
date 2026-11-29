import { expect, test } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

test.use({
  viewport: { width: 320, height: 700 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

test("view switcher fits a 320px phone", async ({ page }) => {
  await createNote(page.request, `Mobile views ${Date.now()}`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  const triggerMetrics = await trigger.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { width: Math.round(rect.width), height: Math.round(rect.height) };
  });
  expect(triggerMetrics.width).toBeGreaterThanOrEqual(44);
  expect(triggerMetrics.height).toBeGreaterThanOrEqual(44);

  await trigger.tap();
  const dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog).toBeVisible();

  const radioMetrics = await dialog
    .getByRole("radio", { name: "Board view" })
    .evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { width: Math.round(rect.width), height: Math.round(rect.height) };
    });
  expect(radioMetrics.height).toBeGreaterThanOrEqual(44);

  const state = await page.evaluate(() => {
    const element = document.querySelector("[data-view-switcher-panel]");
    const rect = element?.getBoundingClientRect();
    const viewport = window.visualViewport;
    return {
      bodyOverflow: document.body.style.overflow,
      rect: rect
        ? {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
            right: rect.right,
          }
        : null,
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

  expect(state.bodyOverflow).toBe("hidden");
  expect(state.rect).not.toBeNull();
  expect(state.viewport).not.toBeNull();
  expect(state.rect!.top).toBeGreaterThanOrEqual(state.viewport!.top - 1);
  expect(state.rect!.bottom).toBeLessThanOrEqual(state.viewport!.bottom + 1);
  expect(state.rect!.left).toBeGreaterThanOrEqual(state.viewport!.left - 1);
  expect(state.rect!.right).toBeLessThanOrEqual(state.viewport!.right + 1);
  expect(state.scrollWidth).toBeLessThanOrEqual(state.clientWidth + 1);

  await dialog.getByRole("button", { name: "Close views" }).tap();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("view switcher follows a shrunk visual viewport", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "WebKit is exercised with real device metrics in the other mobile tests.",
  );

  await createNote(page.request, `Mobile viewport views ${Date.now()}`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "Change view" }).tap();
  await expect(page.getByRole("dialog", { name: "Views" })).toBeVisible();

  await page.evaluate(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    Object.defineProperty(viewport, "height", { configurable: true, value: 420 });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 80 });
    viewport.dispatchEvent(new Event("resize"));
  });

  await expect
    .poll(async () =>
      page.evaluate(() => {
        const element = document.querySelector("[data-view-switcher-panel]");
        const rect = element?.getBoundingClientRect();
        const viewport = window.visualViewport;
        if (!rect || !viewport) return false;
        return (
          rect.top >= viewport.offsetTop - 1 &&
          rect.bottom <= viewport.offsetTop + viewport.height + 1
        );
      }),
    )
    .toBe(true);
});
