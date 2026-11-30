import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  createNote,
  openFilterMenu,
  openNotesMenu,
  waitForNotesGrid,
} from "./helpers";

const LONG_CONTENT = Array.from(
  { length: 80 },
  (_, index) =>
    `Paragraph ${index + 1}: notes stay readable when a long note needs its own scroll surface.`,
).join("\n\n");

async function startAt(page: Page, path: string) {
  await page.goto(path);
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
  await page.reload();
}

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

async function openEditor(page: Page): Promise<Locator> {
  await createNote(page.request, `Scroll editor seed ${Date.now()}`, "Seed body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  return editor;
}

test("editor panes, textarea, and markdown preview use themed scrollbars", async ({
  page,
}) => {
  const theme = await page.goto("/notes").then(() =>
    page.evaluate(() => ({
      track: getComputedStyle(document.documentElement)
        .getPropertyValue("--scrollbar-track")
        .trim(),
      thumb: getComputedStyle(document.documentElement)
        .getPropertyValue("--scrollbar-thumb")
        .trim(),
    })),
  );
  expect(theme.track).not.toBe("");
  expect(theme.thumb).not.toBe("");

  const editor = await openEditor(page);
  const contentPane = editor.locator("[data-note-editor-content-pane]");
  const textarea = editor.getByLabel("Content");

  await expect(contentPane).toHaveAttribute("data-scroll-slider", "");
  await expect(contentPane).toHaveAttribute(
    "data-scroll-slider-orientation",
    "vertical",
  );
  await expect(textarea).toHaveAttribute("data-scroll-slider", "");
  await expect(textarea).toHaveAttribute("data-scroll-slider-size", "sm");

  await textarea.fill(LONG_CONTENT);
  const scrollable = await contentPane.evaluate(
    (el) => el.scrollHeight > el.clientHeight,
  );
  if (scrollable) {
    await contentPane.evaluate((el) => {
      el.scrollTop = 160;
    });
    expect(await contentPane.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  }

  await editor.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = editor.locator(".markdown-preview[data-scroll-slider]").first();
  await expect(preview).toHaveAttribute("data-scroll-slider-orientation", "both");
  await expect(preview).toHaveAttribute("data-scroll-slider-size", "sm");
  await expect
    .poll(() => preview.evaluate((el) => el.scrollHeight > el.clientHeight))
    .toBe(true);
});

test("command palette, filter menu, and hover preview use themed scrollbars", async ({
  page,
}) => {
  const title = `Scroll preview ${Date.now()}`;
  await createNote(page.request, title, LONG_CONTENT);
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Command palette" }).click();

  const palette = page.locator("[data-command-palette]");
  await expect(palette).toHaveAttribute("data-scroll-slider", "");
  await expect(palette.getByRole("listbox")).toHaveAttribute(
    "data-scroll-slider",
    "",
  );
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);

  const filters = await openFilterMenu(page);
  await expect(filters).toHaveAttribute("data-scroll-slider", "");
  await page.keyboard.press("Escape");
  await expect(filters).toHaveCount(0);

  const card = page.locator('[data-slot="card"]').filter({ hasText: title });
  await card.getByRole("link", { name: title, exact: true }).hover();

  const preview = page.locator("[data-note-preview]");
  await expect(preview).toBeVisible();
  const previewBody = preview.locator("[data-scroll-slider]").first();
  await expect(previewBody).toHaveAttribute(
    "data-scroll-slider-orientation",
    "vertical",
  );
});

test("wide table wrapper keeps horizontal scrolling with a themed slider", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 });
  const stamp = String(Date.now());
  await createNote(page.request, `Scroll table ${stamp}`, "Body");

  await startAt(page, "/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await chooseView(page, "Table");

  const table = page.locator("[data-view-table]");
  await expect(table).toHaveAttribute("data-scroll-slider-orientation", "horizontal");
  await expect(table).toHaveAttribute("data-scroll-slider", "");

  const metrics = await table.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeGreaterThan(metrics.clientWidth);

  await table.evaluate((el) => {
    el.scrollLeft = 96;
  });
  await expect
    .poll(() => table.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
});
