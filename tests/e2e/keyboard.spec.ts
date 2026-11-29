import { expect, test } from "@playwright/test";

import { createNote, openNotesMenu, waitForNotesGrid } from "./helpers";

test("action popover traps focus and returns it to the trigger", async ({
  page,
}) => {
  const title = `Keyboard actions ${Date.now()}`;
  await createNote(page.request, title);
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", {
    name: `Show actions for ${title}`,
  });
  const menu = page.getByRole("menu", { name: `Actions for ${title}` });

  await trigger.focus();
  await page.keyboard.press("Enter");

  await expect(menu).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "View full note" }),
  ).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("shortcuts dialog is keyboard reachable and closable", async ({ page }) => {
  await page.goto("/notes");

  const menu = await openNotesMenu(page);
  const trigger = menu.getByRole("button", { name: "Keyboard shortcuts" });
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });

  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Close keyboard shortcuts" }),
  ).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(dialog).toContainText("Ctrl/Cmd + K");
  await expect(dialog).toContainText("Open the command palette");

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More actions" })).toBeFocused();
});

test("delete toast exposes the undo action to keyboard users", async ({
  page,
}) => {
  const title = `Keyboard undo ${Date.now()}`;
  await createNote(page.request, title);
  await page.goto("/notes");

  await page
    .getByRole("button", { name: `Show actions for ${title}` })
    .click();
  await page
    .getByRole("menu", { name: `Actions for ${title}` })
    .getByRole("menuitem", { name: "Delete" })
    .click();

  const toast = page.getByRole("alertdialog");
  await expect(toast).toBeVisible();
  await expect(toast.getByRole("button", { name: "Undo" })).toBeFocused();
});
