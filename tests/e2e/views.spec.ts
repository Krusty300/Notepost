import { expect, test, type Page } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

async function clearViewStorage(page: Page) {
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (
        key.startsWith("notes-app:view-state:v1:") ||
        key.startsWith("notes-app:saved-views:v1:")
      ) {
        localStorage.removeItem(key);
      }
    }
  });
}

async function startAt(page: Page, path: string) {
  await page.goto(path);
  await clearViewStorage(page);
  await page.reload();
}

test("the view switcher is available across authenticated pages", async ({
  page,
}) => {
  const note = await createNote(page.request, `View switcher ${Date.now()}`);
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  for (const path of [
    "/notes",
    `/notes/${note.id}`,
    "/notes/trash",
    "/settings",
  ]) {
    await page.goto(path);
    const trigger = page.getByRole("button", { name: "Change view" }).first();
    await expect(trigger).toBeVisible();

    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Views" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("radiogroup", { name: "Workspace view" }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test("view selection persists without adding a view renderer", async ({
  page,
}) => {
  await createNote(page.request, `View selection ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "Board view" })
    .click();

  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Board view is selected.",
  );
  await expect(page.locator("[data-index]").first()).toBeVisible();
  await expect(page.locator("[data-view-board]")).toHaveCount(0);

  await page.reload();
  await waitForNotesGrid(page);
  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Board view is selected.",
  );
  await expect(trigger).toContainText("Board");

  await trigger.click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: "List view" })
    .click();
  await expect(page.locator("[data-view-placeholder]")).toHaveCount(0);
});

test("saved views survive a reload", async ({ page }) => {
  await createNote(page.request, `Saved views ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Change view" });
  await trigger.click();
  let dialog = page.getByRole("dialog", { name: "Views" });
  await dialog.getByRole("button", { name: "Save current" }).click();
  await dialog
    .getByRole("textbox", { name: "Saved view name" })
    .fill("Focused notes");
  await dialog.getByRole("button", { name: "Save view" }).click();

  await expect(
    dialog.getByRole("button", { name: "Focused notes", exact: true }),
  ).toBeVisible();
  await expect(trigger).toContainText("Focused notes");

  await page.reload();
  await waitForNotesGrid(page);
  await trigger.click();
  dialog = page.getByRole("dialog", { name: "Views" });
  await expect(
    dialog.getByRole("button", { name: "Focused notes", exact: true }),
  ).toBeVisible();

  await dialog
    .getByRole("button", { name: "Delete view Focused notes" })
    .click();
  await expect(
    dialog.getByRole("button", { name: /Focused notes/ }),
  ).toHaveCount(0);
});

test("view keyboard chords switch views and open the save form", async ({
  page,
}) => {
  await createNote(page.request, `View chords ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  await page.keyboard.press("v");
  await page.keyboard.press("b");
  await expect(
    page.getByRole("button", { name: "Change view" }),
  ).toContainText("Board");

  await page.keyboard.press("v");
  await page.keyboard.press("s");
  const dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole("textbox", { name: "Saved view name" });
  await expect(input).toBeFocused();
  await input.fill("Keyboard view");
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(
    dialog.getByRole("button", { name: "Keyboard view", exact: true }),
  ).toBeVisible();
});

test("command palette can switch and save views", async ({ page }) => {
  await createNote(page.request, `Palette views ${Date.now()}`, "Body");
  await startAt(page, "/notes");
  await waitForNotesGrid(page);

  await page.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Calendar view");
  await palette.getByRole("option", { name: /Calendar view/ }).click();

  await expect(page.locator("[data-view-placeholder]")).toContainText(
    "Calendar view is selected.",
  );

  await page.getByRole("button", { name: "Open command palette" }).click();
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill("Save current view");
  await palette.getByRole("option", { name: /Save current view/ }).click();

  const dialog = page.getByRole("dialog", { name: "Views" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("textbox", { name: "Saved view name" }),
  ).toBeFocused();
});
