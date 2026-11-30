import { expect, test } from "@playwright/test";

test("workspace loading shows a simple text status", async ({ page }) => {
  await page.route("**/api/notes**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 10_000));
    await route.continue();
  });

  await page.goto("/notes");

  await expect(
    page.getByText("Your Notes are loading, just a moment please"),
  ).toBeVisible({ timeout: 8000 });
  expect(await page.locator("[data-loading-mascot]").count()).toBe(0);
});
