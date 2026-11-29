import { expect, test } from "@playwright/test";

import {
  createNote,
  createNotebook,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

test.use({
  viewport: { width: 320, height: 800 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

test("note cards show readable tag chips with full tags in tooltips", async ({
  page,
}) => {
  const stamp = Date.now();
  const notebook = await createNotebook(page.request, `Tag card ${stamp}`);
  const image = await uploadImage(page.request);
  const tags = [
    "short",
    "medium-length-tag",
    "extremely-long-tag-name-here",
    "another-long-tag-name",
    "last-tag",
  ];

  await createNote(page.request, `Plain tags ${stamp}`, "Body", tags);
  await createNote(
    page.request,
    `Cover tags ${stamp}`,
    `![cover](/api/images/${image.id})`,
    tags,
    notebook.id,
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(String(stamp));
  await expect(page.getByRole("status").first()).toHaveText("2 notes");

  const plainCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: `Plain tags ${stamp}` });
  const coverCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: `Cover tags ${stamp}` });

  await expect(plainCard.locator("[data-note-tag]")).toHaveCount(4);
  await expect(coverCard.locator("[data-note-tag]")).toHaveCount(2);

  for (const card of [plainCard, coverCard]) {
    const chips = card.locator("[data-note-tag]");
    const count = await chips.count();
    for (let index = 0; index < count; index += 1) {
      const chip = chips.nth(index);
      const title = await chip.getAttribute("title");
      expect(title, `tag ${index} title`).toMatch(/^#/);
      const ellipsis = await chip
        .locator("[data-note-tag-text]")
        .evaluate((element) => getComputedStyle(element).textOverflow);
      expect(ellipsis, `tag ${index} ellipsis`).toBe("ellipsis");
    }

    const hiddenTitle = await card.locator("[data-note-tag-more]").getAttribute("title");
    expect(hiddenTitle).toContain(`#${tags[count]}`);
  }

  const coverBadgeHeight = await coverCard
    .locator("[data-note-card-badges]")
    .evaluate((element) => Math.round(element.getBoundingClientRect().height));
  expect(coverBadgeHeight).toBeLessThanOrEqual(24);

  const plainBodyFits = await plainCard
    .locator("[data-note-card-body]")
    .evaluate(
      (element) => element.scrollWidth <= element.clientWidth + 1,
    );
  expect(plainBodyFits).toBe(true);

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
});
