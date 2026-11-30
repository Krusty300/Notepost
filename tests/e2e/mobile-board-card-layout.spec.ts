import { expect, test, type Locator, type Page } from "@playwright/test";

import { createNote } from "./helpers";

test.use({
  viewport: { width: 320, height: 720 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).tap();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .tap();
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const state = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(state.scrollWidth, `${label} page width`).toBeLessThanOrEqual(
    state.clientWidth + 1,
  );
}

async function expectTouchHeight(locator: Locator, label: string) {
  const height = await locator.evaluate(
    (element) => element.getBoundingClientRect().height,
  );
  expect(height, `${label} touch height`).toBeGreaterThanOrEqual(44);
}

test("board cards fit a 320px phone with compact title and badge rows", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const stamp = String(Date.now());
  const title = `Mobile board layout audit with a deliberately long title ${stamp}`;
  await createNote(
    page.request,
    title,
    "Detailed notes for the cross-functional review and follow-up actions.",
    [
      "type/task",
      "status/todo",
      "priority/high",
      "due/2026-11-25",
      "design",
      "research",
      "cross-functional-review",
      "follow-up",
    ],
  );

  await page.goto("/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Board");

  const card = page.locator("[data-board-card]").filter({ hasText: title });
  await expect(card).toBeVisible();

  const metrics = await card.evaluate((node) => {
    const titleLink = node.querySelector("[data-board-card-title] a");
    const properties = node.querySelector("[data-task-summary]");
    if (
      !(titleLink instanceof HTMLElement) ||
      !(properties instanceof HTMLElement)
    ) {
      return null;
    }
    const lineHeight = parseFloat(getComputedStyle(titleLink).lineHeight);
    return {
      titleWidth: Math.round(titleLink.getBoundingClientRect().width),
      visibleTitleLines: Math.round(titleLink.clientHeight / lineHeight),
      titleClamped: titleLink.scrollHeight > titleLink.clientHeight + 1,
      propertiesHeight: Math.round(properties.getBoundingClientRect().height),
      cardFits: node.scrollWidth <= node.clientWidth + 1,
    };
  });
  expect(metrics).not.toBeNull();
  expect(metrics!.titleWidth).toBeGreaterThanOrEqual(110);
  expect(metrics!.visibleTitleLines).toBeLessThanOrEqual(2);
  expect(metrics!.titleClamped).toBe(true);
  expect(metrics!.propertiesHeight).toBeLessThanOrEqual(24);
  expect(metrics!.cardFits).toBe(true);

  const footer = card.locator("[data-board-card-footer]");
  await expectTouchHeight(
    card.getByRole("checkbox", { name: `Select ${title}` }).locator(".."),
    "board select",
  );
  await expectTouchHeight(
    card.getByRole("button", { name: `Edit task properties for ${title}` }),
    "board inspector toggle",
  );
  await expectTouchHeight(
    footer.getByRole("button", { name: `Move ${title} to next column` }),
    "board move",
  );
  await expectTouchHeight(
    footer.getByRole("link", { name: `Open note: ${title}` }),
    "board open note",
  );
  await expectTouchHeight(
    footer.getByRole("button", { name: `Show actions for ${title}` }),
    "board actions",
  );

  const openNoteDisplay = await footer.evaluate((node) => {
    const link = node.querySelector("a");
    const label = node.querySelector("[data-board-open-label]");
    const move = node.querySelector('button[aria-label^="Move "]');
    if (
      !(link instanceof HTMLElement) ||
      !(label instanceof HTMLElement) ||
      !(move instanceof HTMLElement)
    ) {
      return null;
    }
    return {
      labelWidth: Math.round(label.getBoundingClientRect().width),
      labelText: label.textContent?.trim(),
      iconCount: link.querySelectorAll("svg").length,
      labelVisible: getComputedStyle(label).position !== "absolute",
      wrappedBelowMoves:
        link.getBoundingClientRect().top >
        move.getBoundingClientRect().top + 4,
      fits: node.scrollWidth <= node.clientWidth + 1,
    };
  });
  expect(openNoteDisplay).not.toBeNull();
  expect(openNoteDisplay!.labelText).toBe("Open note");
  expect(openNoteDisplay!.labelVisible).toBe(true);
  expect(openNoteDisplay!.labelWidth, "board open note label width").toBeGreaterThan(20);
  expect(openNoteDisplay!.iconCount).toBe(0);
  expect(openNoteDisplay!.wrappedBelowMoves).toBe(true);
  expect(openNoteDisplay!.fits).toBe(true);

  await expectNoHorizontalOverflow(page, "board");

  await page.evaluate(() => {
    document.body.style.minHeight = "2400px";
    window.scrollTo(0, 0);
  });

  const actionsTrigger = footer.getByRole("button", {
    name: `Show actions for ${title}`,
  });
  await actionsTrigger.tap();
  const actions = page.getByRole("menu", { name: `Actions for ${title}` });
  await expect(actions).toBeVisible();
  await expect(actions).toHaveAttribute("data-sheet", "true");
  await expect(actions).toHaveAttribute("data-scroll-close-ready", "true");

  const sheetMetrics = await actions.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      bottomGap: Math.round(window.innerHeight - rect.bottom),
      centered:
        Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2) < 2,
    };
  });
  expect(sheetMetrics.width, "action sheet width").toBeLessThanOrEqual(320);
  expect(sheetMetrics.bottomGap, "action sheet bottom gap").toBeLessThanOrEqual(16);
  expect(sheetMetrics.centered, "action sheet is centered").toBe(true);

  await expect(
    actions.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();
  await actions.getByRole("menuitem", { name: "Delete" }).focus();
  await page.keyboard.press("Tab");
  await expect(
    actions.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();
  await expectNoHorizontalOverflow(page, "board actions");

  await page.evaluate(() => window.scrollTo(0, 240));
  await expect(actions).toHaveCount(0);
  await expect(actionsTrigger).toBeFocused();
});
