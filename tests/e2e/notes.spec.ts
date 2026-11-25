import { expect, test } from "@playwright/test";

import { createNote } from "./helpers";

test("pinning a note preserves its content and tags", async ({ page }) => {
  const note = await createNote(page.request, "Pin regression", "Important body", [
    "alpha",
    "beta",
  ]);

  const response = await page.request.patch(`/api/notes/${note.id}`, {
    data: { pinned: true },
  });
  expect(response.ok(), await response.text()).toBeTruthy();

  const saved = await (await page.request.get(`/api/notes/${note.id}`)).json();
  expect(saved).toMatchObject({
    pinned: true,
    content: "Important body",
    tags: ["alpha", "beta"],
  });

  await page.goto("/notes");
  await expect(page.getByText("Pin regression")).toBeVisible();
});

test("deleting a note can be undone", async ({ page }) => {
  await createNote(page.request, "Undo me", "Temporary body");
  await page.goto("/notes");

  const card = page.locator('[data-slot="card"]').filter({ hasText: "Undo me" });
  await expect(card).toBeVisible();

  await card
    .getByRole("button", { name: "Show actions for Undo me" })
    .click();
  await page
    .getByRole("dialog", { name: "Actions for Undo me" })
    .getByRole("button", { name: "Delete" })
    .click();

  await expect(card).toHaveCount(0);
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Undo", exact: true })
    .click();
  await expect(card).toBeVisible();
});

test("bulk actions pin and tag selected notes", async ({ page }) => {
  const first = await createNote(page.request, "Bulk one", "First body");
  const second = await createNote(page.request, "Bulk two", "Second body");
  await page.goto("/notes");

  await page.getByRole("checkbox", { name: "Select Bulk one" }).check();
  await page.getByRole("checkbox", { name: "Select Bulk two" }).check();

  const bulkActions = page.getByRole("group", { name: "Bulk actions" });
  await bulkActions
    .getByRole("textbox", { name: "Tag for selected notes" })
    .fill("#bulktag");
  await bulkActions.getByRole("button", { name: "Add tag" }).click();

  // Each bulk action clears the selection, so select the notes again.
  await expect
    .poll(async () => page.getByRole("checkbox", { name: "Select Bulk one" }).isChecked())
    .toBe(false);
  await page.getByRole("checkbox", { name: "Select Bulk one" }).check();
  await page.getByRole("checkbox", { name: "Select Bulk two" }).check();
  await bulkActions.getByRole("button", { name: "Pin", exact: true }).click();

  await expect
    .poll(async () => {
      const ids = [first.id, second.id];
      const notes = await Promise.all(
        ids.map(async (id) =>
          (await (await page.request.get(`/api/notes/${id}`)).json()) as {
            pinned: boolean;
            tags: string[];
          },
        ),
      );
      return notes.every(
        (note) => note.pinned && note.tags.includes("bulktag"),
      );
    })
    .toBe(true);
});
