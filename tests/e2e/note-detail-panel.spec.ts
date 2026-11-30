import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid } from "./helpers";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

async function startAt(page: Page, stamp: string) {
  await page.goto("/notes");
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
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await expect(
    page.getByRole("status").filter({ hasText: /^\d+ notes?$/ }),
  ).toBeVisible();
}

async function chooseView(page: Page, label: string) {
  await page.getByRole("button", { name: "Change view" }).click();
  await page
    .getByRole("dialog", { name: "Views" })
    .getByRole("radio", { name: `${label} view` })
    .click();
}

async function openPanel(page: Page, title: string): Promise<Locator> {
  const link = page.getByRole("link", { name: title, exact: true });
  await expect(link).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: /^\d+ notes?$/ }),
  ).toBeVisible();
  await link.click();

  const panel = page.locator("[data-note-detail-panel]");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("aria-modal", "true");
  return panel;
}

async function openPanelActions(page: Page, panel: Locator): Promise<Locator> {
  await panel.getByRole("button", { name: "Actions", exact: true }).click();
  // The actions menu is portaled to the body, outside the panel element.
  const menu = page.getByRole("dialog", { name: "Note actions" });
  await expect(menu).toBeVisible();
  return menu;
}

async function expectNoViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = results.violations
    .map((violation) => `${violation.id}: ${violation.nodes.length} node(s)`)
    .join(", ");
  expect(results.violations, `${label} — ${summary}`).toEqual([]);
}

test("opens from every workspace view and preserves the filtered context", async ({
  page,
}) => {
  // Six fresh navigations plus view switching can be slow on the E2E database.
  test.setTimeout(180_000);
  const stamp = String(Date.now());
  const day = localDay(new Date());
  const seed = {
    list: await createNote(page.request, `Panel list ${stamp}`, "List body"),
    board: await createNote(page.request, `Panel board ${stamp}`, "Board body", [
      "type/task",
      "status/todo",
      `due/${day}`,
    ]),
    table: await createNote(page.request, `Panel table ${stamp}`, "Table body", [
      "type/task",
      "status/doing",
      `due/${day}`,
    ]),
    calendar: await createNote(
      page.request,
      `Panel calendar ${stamp}`,
      "Calendar body",
      ["type/reminder", `remind/${day}T09:00`],
    ),
    tasks: await createNote(page.request, `Panel tasks ${stamp}`, "Tasks body", [
      "type/task",
      "status/todo",
      `due/${day}`,
    ]),
    reminders: await createNote(
      page.request,
      `Panel reminders ${stamp}`,
      "Reminders body",
      ["type/reminder", `remind/${day}T10:00`],
    ),
  };

  const views = [
    ["List", seed.list],
    ["Board", seed.board],
    ["Table", seed.table],
    ["Calendar", seed.calendar],
    ["Tasks", seed.tasks],
    ["Reminders", seed.reminders],
  ] as const;

  for (const [label, note] of views) {
    await startAt(page, stamp);
    await chooseView(page, label);

    const panel = await openPanel(page, note.title);
    await expect(page).toHaveURL(new RegExp(`/notes/${note.id}$`));
    await expect(
      panel.getByRole("heading", { name: note.title, level: 1 }),
    ).toBeVisible();
    expect((await panel.locator("header").first().innerText()).trim()).toBe(
      note.title,
    );

    const search = page.getByRole("textbox", { name: "Search notes" });
    await expect(search).toHaveValue(stamp);

    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(page).toHaveURL(/\/notes$/);
    await expect(search).toHaveValue(stamp);
  }
});

test("close button, backdrop, and browser back all dismiss the panel", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Panel close ${stamp}`, "Body");
  await startAt(page, stamp);

  const link = page.getByRole("link", { name: note.title, exact: true });
  let panel = await openPanel(page, note.title);
  await panel.getByRole("button", { name: "Close note" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);
  await expect(link).toBeFocused();

  panel = await openPanel(page, note.title);
  await page.mouse.click(12, 12);
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);

  panel = await openPanel(page, note.title);
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);
});

test("hard reloads and deep links render the full note page", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Panel reload ${stamp}`, "Body");
  await startAt(page, stamp);

  const panel = await openPanel(page, note.title);
  await expect(page).toHaveURL(new RegExp(`/notes/${note.id}$`));

  await page.reload();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("main#main-content").last()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: note.title, level: 1 }),
  ).toBeVisible();

  await page.goto(`/notes/${note.id}`);
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(page.locator("main#main-content").last()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: note.title, level: 1 }),
  ).toBeVisible();
});

test("Edit from the panel opens the same slide panel as a live editor", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Panel edit ${stamp}`,
    "A body worth editing",
  );
  await startAt(page, stamp);

  const panel = await openPanel(page, note.title);
  const menu = await openPanelActions(page, panel);
  await menu.getByRole("button", { name: "Edit", exact: true }).click();

  await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.locator("[data-note-editor-panel]")).toBeVisible();
  await expect(editor.getByLabel("Title")).toHaveValue(note.title);
  await expect(editor.getByLabel("Content")).toHaveValue(
    "A body worth editing",
  );
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();

  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(page).toHaveURL(new RegExp(`/notes/${note.id}$`));
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("heading", { name: note.title, level: 1 }),
  ).toBeVisible();
});

test("panel mutations patch the workspace behind the panel", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Panel pin ${stamp}`, "Body");
  await startAt(page, stamp);

  const panel = await openPanel(page, note.title);
  const menu = await openPanelActions(page, panel);
  await menu.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(panel).toContainText("Pinned");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await panel.getByRole("button", { name: "Close note" }).click();

  await expect(panel).toHaveCount(0);
  await expect(
    page.locator('[data-slot="card"]').filter({ hasText: note.title }),
  ).toContainText("Pinned");
});

test("a deleted note shows a panel-safe unavailable state", async ({ page }) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Panel gone ${stamp}`, "Body");
  await startAt(page, stamp);
  // Let the initial filtered fetch settle before deleting, so the UI is left
  // with a stale card rather than racing an in-flight refresh.
  await expect(page.getByRole("status")).toHaveText("1 note");

  // Delete outside the panel so the mounted list still has a stale card. The
  // intercepted loader sees the deletion and must not blank the workspace.
  const response = await page.request.delete(`/api/notes/${note.id}`);
  expect(response.ok(), await response.text()).toBeTruthy();

  const panel = await openPanel(page, note.title);
  await expect(panel).toContainText("This note is no longer available.");
  await expect(page.getByRole("textbox", { name: "Search notes" })).toHaveValue(
    stamp,
  );

  await panel.getByRole("button", { name: "Close panel" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);
});

test("panel body, contents, and find control use themed scroll surfaces", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const content = [
    "# First section",
    Array.from({ length: 40 }, (_, index) => `needle paragraph ${index + 1}`).join(
      "\n\n",
    ),
    "## Second section",
    "needle closes the note",
  ].join("\n\n");
  await createNote(page.request, `Panel scroll ${stamp}`, content);
  await startAt(page, stamp);

  const panel = await openPanel(page, `Panel scroll ${stamp}`);
  const scroll = panel.locator("[data-note-detail-panel-scroll]");
  await expect(scroll).toHaveAttribute("data-scroll-slider", "");
  await expect(scroll).toHaveAttribute("data-scroll-slider-orientation", "vertical");
  await expect
    .poll(() =>
      scroll.evaluate((element) => element.scrollHeight > element.clientHeight),
    )
    .toBe(true);
  await scroll.evaluate((element) => {
    element.scrollTop = 160;
  });
  expect(await scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  await panel.getByRole("button", { name: "Contents", exact: true }).click();
  const toc = panel.locator("[data-note-detail-toc]");
  await expect(toc).toHaveAttribute("data-scroll-slider", "");
  await expect(toc).toHaveAttribute("data-scroll-slider-size", "sm");
  await expect(toc).toContainText("First section");
  await toc.getByRole("button", { name: "First section" }).click();

  await panel.getByRole("button", { name: "Find in note", exact: true }).click();
  const find = panel.getByRole("textbox", { name: "Find in note" });
  await find.fill("needle");
  await expect(panel.locator("[data-note-detail-find]")).toContainText("/");
  await find.press("Enter");
  await expect(find).toBeFocused();
});

test("the panel contents truncates long headings without overflowing", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const heading = `A deliberately very long heading ${stamp} that should truncate inside the panel contents rather than widening it`;
  await createNote(
    page.request,
    `Panel contents overflow ${stamp}`,
    `# ${heading}\n\nIntro paragraph.\n\n## ${heading} continued with even more words`,
  );
  await startAt(page, stamp);

  const panel = await openPanel(page, `Panel contents overflow ${stamp}`);
  await panel.getByRole("button", { name: "Contents", exact: true }).click();

  const toc = panel.locator("[data-note-detail-toc]");
  await expect(toc).toBeVisible();
  const entry = toc.getByRole("button", { name: heading, exact: true });
  await expect(entry).toHaveAttribute("title", heading);

  const layout = await toc.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);

  const panelLayout = await panel.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(panelLayout.scrollWidth).toBeLessThanOrEqual(panelLayout.clientWidth + 1);

  const entryLayout = await entry.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(entryLayout.scrollWidth).toBeGreaterThanOrEqual(entryLayout.clientWidth);
});

test("the panel and its actions dialog have no WCAG A/AA violations", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(page.request, `Panel a11y ${stamp}`, "Body");
  await startAt(page, stamp);

  const panel = await openPanel(page, note.title);
  await expectNoViolations(page, "note detail panel");

  const menu = await openPanelActions(page, panel);
  await expectNoViolations(page, "note detail panel actions");
  await expect(menu).toBeVisible();
});

test("image media sits beside the panel article on desktop and stacks on a phone", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    `Panel media ${stamp}`,
    [
      "Panel intro text.",
      `![pixel](/api/images/${image.id})`,
      "Panel outro text.",
    ].join("\n\n"),
  );
  await startAt(page, stamp);
  const panel = await openPanel(page, note.title);

  const article = panel.locator("[data-note-detail-article]");
  const images = panel.locator("[data-note-images]");
  await expect(images).toBeVisible();
  await expect(article.locator("img")).toHaveCount(0);
  await expect(images.getByRole("img", { name: "pixel" })).toBeVisible();

  const readLayout = () =>
    page.evaluate(() => {
      const article = document.querySelector(
        "[data-note-detail-panel] [data-note-detail-article]",
      );
      const images = document.querySelector(
        "[data-note-detail-panel] [data-note-images]",
      );
      if (!article || !images) return null;
      const a = article.getBoundingClientRect();
      const i = images.getBoundingClientRect();
      return {
        article: { right: a.right, bottom: a.bottom },
        images: { left: i.left, top: i.top },
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });

  const desktop = await readLayout();
  expect(desktop).not.toBeNull();
  expect(desktop!.images.left).toBeGreaterThanOrEqual(desktop!.article.right - 1);
  expect(desktop!.scrollWidth).toBeLessThanOrEqual(desktop!.clientWidth + 1);

  await page.setViewportSize({ width: 375, height: 812 });
  const mobile = await readLayout();
  expect(mobile).not.toBeNull();
  expect(mobile!.images.top).toBeGreaterThanOrEqual(mobile!.article.bottom - 1);
  expect(mobile!.scrollWidth).toBeLessThanOrEqual(mobile!.clientWidth + 1);
});

test("image tiles open a viewer above the panel and restore focus", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    `Panel lightbox ${stamp}`,
    `![panel-image](/api/images/${image.id})`,
  );
  await startAt(page, stamp);
  const panel = await openPanel(page, note.title);

  const tile = panel.getByRole("button", { name: "View image 1 of 1" });
  await tile.click();

  const viewer = page.getByRole("dialog", {
    name: "Image viewer: panel-image",
  });
  await expect(viewer).toBeVisible();
  await expect(page.locator("[data-note-image-lightbox]")).toBeVisible();
  await expect(panel).toBeVisible();
  await expect(viewer.getByRole("img", { name: "panel-image" })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    viewer.getByRole("button", { name: "Download image" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^panel-image\.(png|jpe?g|webp|gif|avif)$/,
  );

  const topSurface = await page.evaluate(() => {
    const element = document.elementFromPoint(
      window.innerWidth / 2,
      window.innerHeight / 2,
    );
    return {
      inLightbox: Boolean(element?.closest("[data-note-image-lightbox]")),
      inPanel: Boolean(element?.closest("[data-note-detail-panel]")),
    };
  });
  expect(topSurface.inLightbox).toBe(true);
  expect(topSurface.inPanel).toBe(false);

  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(tile).toBeFocused();
});
