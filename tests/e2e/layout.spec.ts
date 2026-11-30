import { expect, test, type Page } from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  createNotebook,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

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

type TaskCardMetrics = {
  cardHeight: number;
  bodyFitsVertically: boolean;
  bodyFitsHorizontally: boolean;
  badgeText: string | null;
  summaryHeight: number;
  summaryText: string | null;
  summaryTitle: string | null;
  metaText: string | null;
  excerptHeight: number;
  excerptHasText: boolean;
  footerEndsInsideCard: boolean;
  documentOverflows: boolean;
  cardsInFirstRow: number;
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

async function taskCardMetrics(page: Page): Promise<TaskCardMetrics> {
  return page.locator('[data-slot="card"]').first().evaluate((node) => {
    const card = node as HTMLElement;
    const find = (selector: string) =>
      card.querySelector<HTMLElement>(selector);
    const body = find("[data-note-card-body]");
    const badges = find("[data-note-card-badges]");
    const summary = find("[data-task-summary]");
    const meta = find("[data-note-card-meta]");
    const excerpt = find("[data-note-card-excerpt]");
    const footer = find("[data-note-card-footer]");

    return {
      cardHeight: Math.round(card.getBoundingClientRect().height),
      bodyFitsVertically: body
        ? body.scrollHeight <= body.clientHeight + 1
        : false,
      bodyFitsHorizontally: body
        ? body.scrollWidth <= body.clientWidth + 1
        : false,
      badgeText: badges?.textContent ?? null,
      summaryHeight: summary
        ? Math.round(summary.getBoundingClientRect().height)
        : 0,
      summaryText: summary?.textContent ?? null,
      summaryTitle: summary?.getAttribute("title") ?? null,
      metaText: meta?.textContent ?? null,
      excerptHeight: excerpt
        ? Math.round(excerpt.getBoundingClientRect().height)
        : 0,
      excerptHasText: (excerpt?.textContent?.trim().length ?? 0) > 0,
      footerEndsInsideCard: footer
        ? footer.getBoundingClientRect().bottom <=
          card.getBoundingClientRect().bottom + 1
        : false,
      documentOverflows:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
      cardsInFirstRow:
        document
          .querySelector("[data-index]")
          ?.querySelectorAll('[data-slot="card"]').length ?? 0,
    };
  });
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

test("dense image cards keep every zone inside the card", async ({ page }) => {
  const stamp = Date.now();
  const title = `Dense cover card ${stamp}`;
  const image = await uploadImage(page.request);
  await createNote(
    page.request,
    title,
    [
      `![cover](/api/images/${image.id})`,
      "A deliberately long opening paragraph with follow-up details for the dense card excerpt.",
      "More notes for the preview to clamp without pushing the footer out of the card.",
    ].join("\n\n"),
    ["notebook-tag", "review", "follow-up"],
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "Change view" }).click();
  const dialog = page.getByRole("dialog", { name: "Views" });
  await chooseComboboxOption(
    page,
    dialog.getByRole("combobox", { name: "Card density" }),
    "Dense",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);

  for (const width of [1000, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole("textbox", { name: "Search notes" }).fill(title);
    await expect(page.getByRole("status").first()).toHaveText("1 note");

    const card = page.locator('[data-slot="card"]').first();
    await expect(card).toHaveAttribute("data-density", "dense");

    const metrics = await card.evaluate((element) => {
      const cardElement = element as HTMLElement;
      const find = (selector: string) =>
        cardElement.querySelector<HTMLElement>(selector);
      const cover = find("[data-note-card-cover]");
      const body = find("[data-note-card-body]");
      const titleLink = find("[data-note-card-title]");
      const excerpt = find("[data-note-card-excerpt]");
      const footer = find("[data-note-card-footer]");
      const rect = (target: HTMLElement | null) => target?.getBoundingClientRect();
      const lineHeight = titleLink
        ? parseFloat(getComputedStyle(titleLink).lineHeight)
        : 0;

      return {
        cardHeight: Math.round(rect(cardElement)!.height),
        coverHeight: Math.round(rect(cover)!.height),
        titleHeight: Math.round(rect(titleLink)!.height),
        visibleTitleLines: Math.round(
          titleLink ? titleLink.clientHeight / lineHeight : 0,
        ),
        titleTooltip: titleLink?.getAttribute("title"),
        bodyFitsVertically: body
          ? body.scrollHeight <= body.clientHeight + 1
          : false,
        bodyFitsHorizontally: body
          ? body.scrollWidth <= body.clientWidth + 1
          : false,
        excerptOverFooter:
          rect(excerpt) && rect(footer)
            ? rect(excerpt)!.bottom > rect(footer)!.top + 1
            : false,
        footerInside:
          rect(footer) && rect(cardElement)
            ? rect(footer)!.bottom <= rect(cardElement)!.bottom + 1
            : false,
        documentOverflows:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 1,
      };
    });

    const context = `width ${width}: ${JSON.stringify(metrics)}`;
    expect(metrics.cardHeight, context).toBe(288);
    expect(metrics.coverHeight, context).toBe(80);
    expect(metrics.visibleTitleLines, context).toBe(1);
    expect(metrics.titleTooltip, context).toBe(title);
    expect(metrics.bodyFitsVertically, context).toBe(true);
    expect(metrics.bodyFitsHorizontally, context).toBe(true);
    expect(metrics.excerptOverFooter, context).toBe(false);
    expect(metrics.footerInside, context).toBe(true);
    expect(metrics.documentOverflows, context).toBe(false);
  }

  await page.reload();
  await waitForNotesGrid(page);
  await expect(page.locator('[data-slot="card"]').first()).toHaveAttribute(
    "data-density",
    "dense",
  );
});

test("long-title cover cards keep tag borders fully visible", async ({
  page,
}) => {
  const stamp = Date.now();
  const image = await uploadImage(page.request);
  const notebook = await createNotebook(page.request, `Reviews ${stamp}`);
  const title = `‘The Boys’ Series Finale: Why Fans Are Divided By a Near Perfect Ending ${stamp}`;
  await createNote(
    page.request,
    title,
    `![cover](/api/images/${image.id})\n\nA long review body with enough text to fill the excerpt while the title wraps to two lines.`,
    ["notepad", "hollywood", "randoms"],
    notebook.id,
  );

  for (const width of [900, 320]) {
    await page.setViewportSize({ width, height: 900 });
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
      const body = find("[data-note-card-body]");
      const badges = find("[data-note-card-badges]");
      const excerpt = find("[data-note-card-excerpt]");
      const footer = find("[data-note-card-footer]");
      const badgeRow = badges?.getBoundingClientRect();
      const badgeRects = badges
        ? [...badges.querySelectorAll('[data-slot="badge"]')].map((badge) =>
            badge.getBoundingClientRect(),
          )
        : [];

      return {
        cardHeight: cardElement.getBoundingClientRect().height,
        bodyFitsVertically: body
          ? body.scrollHeight <= body.clientHeight + 1
          : false,
        bodyFitsHorizontally: body
          ? body.scrollWidth <= body.clientWidth + 1
          : false,
        badgeHeight: badgeRow?.height ?? 0,
        badgeChildrenFit:
          badgeRow !== undefined &&
          badgeRects.length > 0 &&
          badgeRects.every(
            (rect) =>
              rect.top >= badgeRow.top - 1 &&
              rect.bottom <= badgeRow.bottom + 1,
          ),
        excerptHeight: excerpt?.getBoundingClientRect().height ?? 0,
        footerEndsInsideCard: footer
          ? footer.getBoundingClientRect().bottom <=
            cardElement.getBoundingClientRect().bottom + 1
          : false,
        documentOverflows:
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth + 1,
      };
    });

    const context = `width ${width}: ${JSON.stringify(metrics)}`;
    expect(metrics.cardHeight, context).toBe(384);
    expect(metrics.bodyFitsVertically, context).toBe(true);
    expect(metrics.bodyFitsHorizontally, context).toBe(true);
    expect(metrics.badgeHeight, context).toBeGreaterThanOrEqual(22);
    expect(metrics.badgeHeight, context).toBeLessThanOrEqual(24);
    expect(metrics.badgeChildrenFit, context).toBe(true);
    expect(metrics.excerptHeight, context).toBeGreaterThanOrEqual(24);
    expect(metrics.footerEndsInsideCard, context).toBe(true);
    expect(metrics.documentOverflows, context).toBe(false);
  }
});

test("task-rich note cards keep every zone visible from desktop to phone", async ({
  page,
}) => {
  const stamp = Date.now();
  const title = `Task card layout ${stamp}`;
  await createNote(
    page.request,
    title,
    "A body with enough content to fill the card excerpt and prove that task metadata does not hide it.",
    [
      "type/task",
      "status/doing",
      "priority/high",
      "due/2026-12-01T11:30",
      "remind/2026-12-01T11:00",
      "recur/weekly",
      "snooze/1h",
      "release",
    ],
  );

  for (const width of [1280, 900, 768, 520, 430, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("textbox", { name: "Search notes" }).fill(title);
    await expect(page.getByRole("status").first()).toHaveText("1 note", {
      timeout: 15000,
    });

    const card = page.locator('[data-slot="card"]').first();
    await expect(card.locator("[data-task-summary]")).toBeVisible();

    const metrics = await taskCardMetrics(page);
    const context = `width ${width}: ${JSON.stringify(metrics)}`;
    expect(metrics.cardHeight, context).toBe(384);
    expect(metrics.bodyFitsVertically, context).toBe(true);
    expect(metrics.bodyFitsHorizontally, context).toBe(true);
    expect(metrics.summaryHeight, context).toBeLessThanOrEqual(24);
    expect(metrics.summaryText, context).toContain("In progress");
    expect(metrics.summaryText, context).toContain("High priority");
    expect(metrics.summaryText, context).toContain("+4");
    expect(metrics.summaryTitle, context).toContain("Due 2026-12-01 · 11:30");
    expect(metrics.badgeText, context).toContain("#release");
    expect(metrics.badgeText, context).not.toContain("type/task");
    expect(metrics.metaText, context).toContain("words");
    expect(metrics.metaText, context).toContain("Updated");
    expect(metrics.excerptHeight, context).toBeGreaterThanOrEqual(24);
    expect(metrics.excerptHasText, context).toBe(true);
    expect(metrics.footerEndsInsideCard, context).toBe(true);
    expect(metrics.documentOverflows, context).toBe(false);
    expect(metrics.cardsInFirstRow, context).toBe(1);
  }
});
