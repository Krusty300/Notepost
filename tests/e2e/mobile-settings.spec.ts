import { expect, type Locator, type Page, test } from "@playwright/test";

test.use({
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

const VIEWPORTS = [
  { width: 320, height: 700, label: "320px phone" },
  { width: 375, height: 812, label: "375px phone" },
  { width: 390, height: 844, label: "390px phone" },
  { width: 430, height: 932, label: "430px phone" },
  { width: 667, height: 375, label: "667px landscape phone" },
];

async function openSettings(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
}

async function expectTouchTarget(locator: Locator, label: string) {
  const metrics = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });

  expect(metrics.width, `${label} width`).toBeGreaterThanOrEqual(44);
  expect(metrics.height, `${label} height`).toBeGreaterThanOrEqual(44);
}

for (const viewport of VIEWPORTS) {
  test(`settings fits a ${viewport.label}`, async ({ page }) => {
    await openSettings(page, viewport.width, viewport.height);

    const metrics = await page.evaluate(() => ({
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      visualScale: window.visualViewport?.scale ?? 1,
    }));

    expect(
      metrics.scrollWidth,
      `${viewport.label}: ${JSON.stringify(metrics)}`,
    ).toBeLessThanOrEqual(metrics.clientWidth + 1);
    expect(metrics.visualScale).toBeGreaterThanOrEqual(0.99);
  });
}

test("settings controls have 44px phone touch targets", async ({ page }) => {
  await openSettings(page, 320, 700);

  await expectTouchTarget(
    page.getByRole("link", { name: "Back to notes" }),
    "Back to notes",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "System" }),
    "System theme",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Teal accent" }),
    "Teal accent",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Save profile" }),
    "Save profile",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Show password" }).first(),
    "Show password",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Change password" }),
    "Change password",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Download JSON backup" }),
    "Download JSON backup",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Create backup now" }),
    "Create backup now",
  );
  await expectTouchTarget(
    page.getByRole("button", { name: "Delete account" }),
    "Delete account",
  );
  await expectTouchTarget(
    page.getByRole("combobox", { name: "Import mode" }),
    "Import mode",
  );
  await expectTouchTarget(page.locator("#import-files"), "Import files");
});
