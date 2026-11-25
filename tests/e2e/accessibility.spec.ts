import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();

  const summary = results.violations
    .map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)
    .join(", ");

  expect(results.violations, `${label} — ${summary}`).toEqual([]);
}

test.describe("public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const route of ["/", "/login", "/register"]) {
    test(`${route} has no WCAG A/AA violations`, async ({ page }) => {
      await page.goto(route);
      await expectNoViolations(page, route);
    });
  }
});

test.describe("authenticated pages", () => {
  test("/notes has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/notes");
    await expectNoViolations(page, "/notes");
  });

  test("/settings has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/settings");
    await expectNoViolations(page, "/settings");
  });
});
