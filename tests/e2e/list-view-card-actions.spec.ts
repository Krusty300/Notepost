import { expect, test, type Page } from "@playwright/test";

import {
  createNote,
  openFilterMenu,
  waitForNotesGrid,
  type CreatedNote,
} from "./helpers";

function cardFor(page: Page, title: string) {
  return page.locator('[data-slot="card"]').filter({ hasText: title });
}

function actionsTriggerFor(page: Page, title: string) {
  return page.getByRole("button", { name: `Show actions for ${title}` });
}

function actionsMenuFor(page: Page, title: string) {
  return page.getByRole("menu", { name: `Actions for ${title}` });
}

async function prepareListNote(page: Page, title: string): Promise<CreatedNote> {
  const note = await createNote(page.request, title, "List interaction body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await expect(cardFor(page, title)).toBeVisible();
  return note;
}

test("card menu replaces the preview without disturbing selection", async ({
  page,
}) => {
  const title = `List preview handoff ${Date.now()}`;
  await prepareListNote(page, title);

  const card = cardFor(page, title);
  const checkbox = card.getByRole("checkbox", { name: `Select ${title}` });
  const trigger = actionsTriggerFor(page, title);
  const preview = page.locator("[data-note-preview]");
  const menu = actionsMenuFor(page, title);

  await checkbox.check();
  await card.getByRole("link", { name: title, exact: true }).hover();
  await expect(preview).toBeVisible();

  await trigger.click();
  await expect(preview).toHaveCount(0);
  await expect(menu).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(page.getByRole("group", { name: "Bulk actions" })).toContainText(
    "1 selected",
  );

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(checkbox).toBeChecked();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("open note navigates without showing the title hover preview", async ({
  page,
}) => {
  const title = `List open link ${Date.now()}`;
  const note = await prepareListNote(page, title);
  const card = cardFor(page, title);
  const preview = page.locator("[data-note-preview]");
  const titleLink = card.getByRole("link", { name: title, exact: true });
  const openLink = card.getByRole("link", { name: "Open note", exact: true });

  await titleLink.hover();
  await expect(preview).toBeVisible();

  await openLink.hover();
  await expect(preview).toHaveCount(0);

  await openLink.focus();
  await expect(preview).toHaveCount(0);

  await openLink.click();
  await page.waitForURL(`/notes/${note.id}`);
  await expect(preview).toHaveCount(0);
});

test("global shortcuts do not stack a palette over the preview or card menu", async ({
  page,
}) => {
  const title = `List shortcut guard ${Date.now()}`;
  await prepareListNote(page, title);

  const card = cardFor(page, title);
  const trigger = actionsTriggerFor(page, title);
  const menu = actionsMenuFor(page, title);
  const preview = page.locator("[data-note-preview]");
  const palette = page.getByRole("dialog", { name: "Command palette" });

  await trigger.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(palette).toHaveCount(0);
  await expect(menu).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await card.getByRole("link", { name: title, exact: true }).hover();
  await expect(preview).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(palette).toHaveCount(0);
  await expect(preview).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
});

test("outside clicks and header dialogs close the card menu cleanly", async ({
  page,
}) => {
  const title = `List outside dismissal ${Date.now()}`;
  await prepareListNote(page, title);

  const trigger = actionsTriggerFor(page, title);
  const menu = actionsMenuFor(page, title);

  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();

  await page.getByRole("heading", { name: "My Notes" }).click();
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(menu).toBeVisible();
  const filters = await openFilterMenu(page);
  await expect(menu).toHaveCount(0);
  await expect(filters).toBeVisible();

  await page.keyboard.press("?");
  await expect(
    page.getByRole("dialog", { name: "Keyboard shortcuts" }),
  ).toHaveCount(0);
  await expect(filters).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(filters).toHaveCount(0);
});

test("keyboard and modal previews dismiss without reopening", async ({
  page,
}) => {
  const title = `List preview focus ${Date.now()}`;
  await prepareListNote(page, title);

  const titleLink = cardFor(page, title).getByRole("link", {
    name: title,
    exact: true,
  });
  const preview = page.locator("[data-note-preview]");

  await titleLink.focus();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("aria-modal", "true");

  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await expect(titleLink).toBeFocused();

  // Focus was already restored by Escape; blur so the next focus is a new event.
  await titleLink.evaluate((element) => (element as HTMLElement).blur());
  await expect(titleLink).not.toBeFocused();
  await titleLink.focus();
  await expect(preview).toBeVisible();
  await page.getByRole("heading", { name: "My Notes" }).click();
  await expect(preview).toHaveCount(0);
  await expect(titleLink).toBeFocused();
});

test("editing from the card menu closes both the preview and the menu", async ({
  page,
}) => {
  const title = `List edit handoff ${Date.now()}`;
  const note = await prepareListNote(page, title);

  const card = cardFor(page, title);
  const preview = page.locator("[data-note-preview]");
  const menu = actionsMenuFor(page, title);

  await card.getByRole("link", { name: title, exact: true }).hover();
  await expect(preview).toBeVisible();

  await actionsTriggerFor(page, title).click();
  await expect(preview).toHaveCount(0);
  await menu.getByRole("menuitem", { name: "Edit" }).click();

  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/notes/${note.id}/edit$`));
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("textbox", { name: "Title" })).toHaveValue(
    title,
  );
  await expect(preview).toHaveCount(0);
});

test("delete Undo survives a later pin toast from another card", async ({
  page,
}) => {
  const stamp = Date.now();
  const deleteTitle = `List undo keep ${stamp}`;
  const pinTitle = `List pin queue ${stamp}`;
  await createNote(page.request, deleteTitle, "Delete me");
  await prepareListNote(page, pinTitle);

  await actionsTriggerFor(page, deleteTitle).click();
  await actionsMenuFor(page, deleteTitle)
    .getByRole("menuitem", { name: "Delete" })
    .click();

  const undoToast = page
    .getByRole("alertdialog")
    .filter({ hasText: `Moved “${deleteTitle}” to trash.` });
  await expect(undoToast).toBeVisible();
  const undo = undoToast.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toHaveAttribute("data-toast-undo", "");

  await actionsTriggerFor(page, pinTitle).click();
  await actionsMenuFor(page, pinTitle)
    .getByRole("menuitemcheckbox", { name: "Pin" })
    .click();

  await expect(undoToast).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Note pinned." }),
  ).toHaveCount(0);

  await undo.click();
  await expect(cardFor(page, deleteTitle)).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Note pinned." }),
  ).toBeVisible();
});
