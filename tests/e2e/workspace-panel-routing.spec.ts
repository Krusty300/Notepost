import { expect, test, type Page } from "@playwright/test";

import { openNotesMenu } from "./helpers";

async function expectWorkspacePage(page: Page, heading: string) {
  await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(
    page.getByText("This note is no longer available."),
  ).toHaveCount(0);
}

test("organization entry points open the drawer without a stale note panel", async ({
  page,
}) => {
  await page.goto("/notes");
  await expect(page.getByRole("heading", { name: "My Notes" })).toBeVisible();

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Manage tags" }).click();
  await expect(page).toHaveURL(/organize=tags$/);
  await expectWorkspacePage(page, "Manage tags");

  const drawer = page.getByRole("dialog", { name: "Organize notes" });
  await drawer.getByRole("tab", { name: "Notebooks" }).click();
  await expect(page).toHaveURL(/organize=notebooks$/);
  await expectWorkspacePage(page, "Manage notebooks");

  await drawer.getByRole("button", { name: "Close organization drawer" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(page).not.toHaveURL(/organize=/);
  await expectWorkspacePage(page, "My Notes");
});

test("the command palette opens notebooks without a stale note panel", async ({
  page,
}) => {
  await page.goto("/notes");
  await expect(page.getByRole("heading", { name: "My Notes" })).toBeVisible();
  await page.keyboard.press("Control+k");

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Manage notebooks");
  await palette.getByRole("option", { name: /Manage notebooks/ }).click();

  await expect(page).toHaveURL(/organize=notebooks$/);
  await expectWorkspacePage(page, "Manage notebooks");
});
