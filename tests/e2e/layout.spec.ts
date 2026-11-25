import { expect, test, type Page } from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid } from "./helpers";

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
    expect(box.height).toBe(384);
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

test("image cards display every zone with long content", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  const stamp = Date.now();
  const title = `Image card ${stamp}`;
  const firstImage = await uploadImage(page.request);
  const secondImage = await uploadImage(page.request);
  const paragraphs = Array.from(
    { length: 18 },
    (_, index) =>
      `Paragraph ${index + 1} covers planning, review, and follow-up details that should stay inside the card excerpt without hiding the footer.`,
  );
  const content = [
    "A deliberately long opening paragraph with enough words to wrap across several lines inside the card excerpt.",
    `![first image](/api/images/${firstImage.id})`,
    ...paragraphs,
    `![second image](/api/images/${secondImage.id})`,
  ].join("\n\n");
  const note = await createNote(page.request, title, content, [
    "first-long-tag",
    "second-long-tag",
    "third-long-tag",
    "fourth-long-tag",
  ]);
  const pinResponse = await page.request.patch(`/api/notes/${note.id}`, {
    data: { pinned: true },
  });
  expect(pinResponse.ok(), await pinResponse.text()).toBeTruthy();

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await expect(page.getByRole("status").first()).toHaveText("1 note");

  const card = page.locator('[data-slot="card"]').first();
  await expect(card).toBeVisible();

  const metrics = await card.evaluate((element) => {
    const cardElement = element as HTMLElement;
    const find = (selector: string) =>
      cardElement.querySelector<HTMLElement>(selector);
    const cover = find("[data-note-card-cover]");
    const body = find("[data-note-card-body]");
    const badges = find("[data-note-card-badges]");
    const titleLink = find("[data-note-card-title]");
    const meta = find("[data-note-card-meta]");
    const excerpt = find("[data-note-card-excerpt]");
    const footer = find("[data-note-card-footer]");
    const height = (target: HTMLElement | null) =>
      target ? Math.round(target.getBoundingClientRect().height) : 0;
    const bottom = (target: HTMLElement | null) =>
      target ? target.getBoundingClientRect().bottom : 0;
    const top = (target: HTMLElement | null) =>
      target ? target.getBoundingClientRect().top : 0;

    return {
      cardHeight: height(cardElement),
      coverHeight: height(cover),
      coverImageLoading:
        cover?.querySelector("img")?.getAttribute("loading") ?? null,
      moreImagesBadge: cover?.textContent?.includes("+1 more") ?? false,
      badgeHeight: height(badges),
      titleHeight: height(titleLink),
      metaHeight: height(meta),
      excerptHeight: height(excerpt),
      excerptHasText: (excerpt?.textContent?.trim().length ?? 0) > 0,
      footerHeight: height(footer),
      bodyFitsVertically: body
        ? body.scrollHeight <= body.clientHeight + 1
        : false,
      bodyFitsHorizontally: body
        ? body.scrollWidth <= body.clientWidth + 1
        : false,
      coverStartsInsideCard: cover ? top(cover) >= top(cardElement) - 1 : false,
      footerEndsInsideCard: footer
        ? bottom(footer) <= bottom(cardElement) + 1
        : false,
    };
  });

  expect(metrics.cardHeight).toBe(384);
  expect(metrics.coverHeight).toBe(128);
  expect(metrics.coverImageLoading).toBe("lazy");
  expect(metrics.moreImagesBadge).toBe(true);
  expect(metrics.badgeHeight).toBeLessThanOrEqual(24);
  expect(metrics.titleHeight).toBeLessThanOrEqual(45);
  expect(metrics.metaHeight).toBeLessThanOrEqual(18);
  expect(metrics.excerptHeight).toBeGreaterThanOrEqual(24);
  expect(metrics.excerptHasText).toBe(true);
  expect(metrics.footerHeight).toBeGreaterThan(0);
  expect(metrics.bodyFitsVertically).toBe(true);
  expect(metrics.bodyFitsHorizontally).toBe(true);
  expect(metrics.coverStartsInsideCard).toBe(true);
  expect(metrics.footerEndsInsideCard).toBe(true);
});
