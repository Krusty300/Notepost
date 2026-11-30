import { expect, test } from "@playwright/test";

import { openNotesMenu } from "./helpers";

const MAX_DEPTH_ERROR = "Maximum update depth exceeded";

function watchForUpdateLoop(page: import("@playwright/test").Page) {
  const errors: string[] = [];

  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  return errors;
}

async function burstViewportEvents(page: import("@playwright/test").Page) {
  await page.evaluate(() => {
    const viewport = window.visualViewport;
    for (let index = 0; index < 40; index += 1) {
      viewport?.dispatchEvent(new Event("resize"));
      viewport?.dispatchEvent(new Event("scroll"));
      window.dispatchEvent(new Event("resize"));
    }
  });
  await page.waitForTimeout(250);
}

test("visual viewport bursts do not trigger an update loop", async ({ page }) => {
  const errors = watchForUpdateLoop(page);

  await page.goto("/notes");
  await expect(page.getByRole("heading", { name: "My Notes" })).toBeVisible();
  await burstViewportEvents(page);

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: /command palette/i });
  await expect(palette).toBeVisible();
  await burstViewportEvents(page);
  await expect(palette).toBeVisible();

  expect(errors.filter((message) => message.includes(MAX_DEPTH_ERROR))).toEqual(
    [],
  );
});
