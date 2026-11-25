import { expect, test, type Page } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

type CardGeometry = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  height: number;
  radius: string;
  borderWidth: string;
  background: string;
};

async function cardGeometry(page: Page): Promise<CardGeometry[]> {
  return page.locator('[data-slot="card"]').evaluateAll((nodes) =>
    nodes.map((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        height: rect.height,
        radius: style.borderTopLeftRadius,
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
      };
    }),
  );
}

test("note cards keep even horizontal and vertical gutters", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  const stamp = Date.now();
  const titles = Array.from(
    { length: 6 },
    (_, index) => `Layout card ${stamp} ${index}`,
  );

  for (const [index, title] of titles.entries()) {
    await createNote(page.request, title, `Layout body ${index}`);
  }

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page
    .getByRole("textbox", { name: "Search notes" })
    .fill(`Layout card ${stamp}`);
  await expect(page.getByRole("status").first()).toHaveText("6 notes");
  await expect(page.locator('[data-index]').nth(1)).toBeVisible();

  const cards = page.locator('[data-slot="card"]');
  await expect(cards).toHaveCount(6);
  await page.locator('[data-index]').nth(1).scrollIntoViewIfNeeded();

  const boxes = await cardGeometry(page);
  expect(boxes).toHaveLength(6);

  const firstRow = boxes.slice(0, 3);
  const secondRow = boxes.slice(3, 6);
  const horizontalGaps = firstRow.slice(1).map(
    (box, index) => box.left - firstRow[index].right,
  );
  const verticalGaps = secondRow.map(
    (box, index) => box.top - firstRow[index].bottom,
  );

  for (const gap of horizontalGaps) {
    expect(gap).toBeGreaterThanOrEqual(12);
    expect(gap).toBeLessThanOrEqual(24);
  }
  for (const gap of verticalGaps) {
    expect(gap).toBeGreaterThanOrEqual(12);
    expect(gap).toBeLessThanOrEqual(24);
  }

  for (const box of boxes) {
    expect(box.height).toBe(352);
    expect(box.radius).toBe("16px");
    expect(box.borderWidth).toBe("1px");
  }
});

test("the hover preview extends the note card surface", async ({ page }) => {
  const stamp = Date.now();
  const title = `Card preview ${stamp}`;
  await createNote(page.request, title, "A short body for the preview.");

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await expect(page.getByRole("link", { name: title })).toBeVisible();

  await page.getByRole("link", { name: title }).hover();
  await expect(page.getByRole("dialog", { name: title })).toBeVisible();

  const [card] = await cardGeometry(page);
  const preview = await page
    .locator("[data-note-preview]")
    .evaluate((node) => {
      const style = getComputedStyle(node);
      return {
        radius: style.borderTopLeftRadius,
        borderWidth: style.borderTopWidth,
        background: style.backgroundColor,
      };
    });

  expect(preview.radius).toBe(card.radius);
  expect(preview.borderWidth).toBe(card.borderWidth);
  expect(preview.background).not.toBe("rgba(0, 0, 0, 0)");
});
