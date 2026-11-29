import { expect, test, type Page } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: /Change view:/ }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

test("board cards keep the title, badges, and footer compact", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const longTitle = `Board layout audit with a deliberately long title ${stamp}`;
  const pinnedTitle = `Pinned board card ${stamp}`;
  await createNote(
    page.request,
    longTitle,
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
  const pinned = await createNote(
    page.request,
    pinnedTitle,
    "Pinned body",
    ["type/task", "status/todo"],
  );
  const pinResponse = await page.request.patch(`/api/notes/${pinned.id}`, {
    data: { pinned: true },
  });
  expect(pinResponse.ok(), await pinResponse.text()).toBeTruthy();

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await chooseView(page, "Board");

  const card = page
    .locator("[data-board-card]")
    .filter({ hasText: longTitle });
  await expect(card).toBeVisible();

  const metrics = await card.evaluate((node) => {
    const title = node.querySelector("[data-board-card-title] a");
    const properties = node.querySelector("[data-task-summary]");
    if (!(title instanceof HTMLElement) || !(properties instanceof HTMLElement)) {
      return null;
    }
    const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
    return {
      titleWidth: Math.round(title.getBoundingClientRect().width),
      visibleTitleLines: Math.round(title.clientHeight / lineHeight),
      titleClamped: title.scrollHeight > title.clientHeight + 1,
      titleTooltip: title.getAttribute("title"),
      propertiesHeight: Math.round(properties.getBoundingClientRect().height),
      propertiesWrap: getComputedStyle(properties).flexWrap,
      cardFits: node.scrollWidth <= node.clientWidth + 1,
    };
  });
  expect(metrics).not.toBeNull();
  expect(metrics!.titleWidth).toBeGreaterThanOrEqual(110);
  expect(metrics!.visibleTitleLines).toBeLessThanOrEqual(3);
  expect(metrics!.titleClamped).toBe(true);
  expect(metrics!.titleTooltip).toBe(longTitle);
  expect(metrics!.propertiesHeight).toBeLessThanOrEqual(24);
  expect(metrics!.propertiesWrap).toBe("nowrap");
  expect(metrics!.cardFits).toBe(true);

  await expect(card.locator("[data-board-card-excerpt]")).toBeVisible();
  await expect(card.locator("[data-board-card-meta]")).toBeVisible();

  const footer = card.locator("[data-board-card-footer]");
  await expect(
    footer.getByRole("button", { name: `Move ${longTitle} to next column` }),
  ).toBeVisible();
  const openNoteLink = footer.getByRole("link", {
    name: `Open note: ${longTitle}`,
  });
  await expect(openNoteLink).toBeVisible();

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
      sameRow:
        Math.abs(
          link.getBoundingClientRect().top - move.getBoundingClientRect().top,
        ) < 4,
      fits: node.scrollWidth <= node.clientWidth + 1,
    };
  });
  expect(openNoteDisplay).not.toBeNull();
  expect(openNoteDisplay!.labelText).toBe("Open note");
  expect(openNoteDisplay!.labelWidth).toBeGreaterThan(20);
  expect(openNoteDisplay!.iconCount).toBe(0);
  expect(openNoteDisplay!.sameRow).toBe(true);
  expect(openNoteDisplay!.fits).toBe(true);

  await expect(
    page.locator("[data-board-card]").filter({ hasText: pinnedTitle }).locator('[title="Pinned"]'),
  ).toBeVisible();

  await card.getByRole("checkbox", { name: `Select ${longTitle}` }).check();
  await expect(card).toHaveClass(/ring-2/);

  const actionsTrigger = card.getByRole("button", {
    name: `Show actions for ${longTitle}`,
  });
  await actionsTrigger.click();
  const actions = page.getByRole("menu", {
    name: `Actions for ${longTitle}`,
  });
  await expect(actions).toBeVisible();
  await expect(actions.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  await expect(
    actions.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(actions).toHaveCount(0);
  await expect(actionsTrigger).toBeFocused();
});
