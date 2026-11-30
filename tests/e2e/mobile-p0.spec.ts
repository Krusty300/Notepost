import { expect, test } from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  openFilterMenu,
  openNoteActions,
  openNotesMenu,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

test.use({
  viewport: { width: 320, height: 700 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

test("notes header and grid fit a 320px phone", async ({ page }) => {
  const stamp = Date.now();
  await createNote(page.request, `Mobile header ${stamp} A`, "Body");
  await createNote(page.request, `Mobile header ${stamp} B`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visualScale: window.visualViewport?.scale ?? 1,
    cardsInFirstRow:
      document
        .querySelector("[data-index]")
        ?.querySelectorAll('[data-slot="card"]').length ?? 0,
  }));

  expect(metrics.scrollWidth, JSON.stringify(metrics)).toBeLessThanOrEqual(
    metrics.clientWidth + 1,
  );
  expect(metrics.visualScale).toBeGreaterThanOrEqual(0.99);
  expect(metrics.cardsInFirstRow).toBe(1);

  const newNoteHeight = await page
    .getByRole("button", { name: "New note" })
    .evaluate((element) => element.getBoundingClientRect().height);
  expect(newNoteHeight, "new note button height").toBeGreaterThanOrEqual(44);

  const menu = await openNotesMenu(page);
  await expect(menu.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("card selection uses a large target without opening actions", async ({
  page,
}) => {
  const title = `Mobile selection ${Date.now()}`;
  await createNote(page.request, title, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const label = page.locator("[data-note-card-select]").first();
  const target = await label.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  });

  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);

  const checkbox = label.getByRole("checkbox");
  await checkbox.tap();
  await expect(checkbox).toBeChecked();
  await expect(page.locator("[data-note-card-actions]")).toHaveCount(0);
});

test("editor task controls fit a 320px phone with large touch targets", async ({
  page,
}) => {
  await createNote(page.request, `Mobile editor controls ${Date.now()}`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).tap();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const panel = editor.locator("[data-note-properties]");
  const kind = panel.getByRole("combobox", { name: "Kind" });
  await expect(kind).toHaveText("Note");
  await chooseComboboxOption(page, kind, "Task", { exact: false });

  const trigger = panel.getByRole("button", { name: "Open task form" });
  const close = editor.getByRole("button", { name: "Close editor" });

  for (const target of [kind, trigger, close]) {
    const size = await target.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { width: Math.round(rect.width), height: Math.round(rect.height) };
    });
    expect(size.height, JSON.stringify(size)).toBeGreaterThanOrEqual(44);
  }

  await trigger.tap();
  const form = page.locator("[data-task-form-popover]");
  const status = form.getByRole("combobox", { name: "Status" });
  await expect(status).toBeVisible();

  const layout = await form.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const statusTrigger = element.querySelector<HTMLElement>(
      "[data-combobox-trigger]",
    );
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      // offset* ignores the popover's entry scale transform.
      statusWidth: statusTrigger?.offsetWidth ?? 0,
      statusHeight: statusTrigger?.offsetHeight ?? 0,
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.left).toBeGreaterThanOrEqual(-1);
  expect(layout.right).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.statusWidth).toBeGreaterThanOrEqual(200);
  expect(layout.statusHeight).toBeGreaterThanOrEqual(44);
  expect(layout.height).toBeLessThanOrEqual(700);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);

  await form.getByLabel("Due date").tap();
  const calendar = page.locator("[data-calendar-panel]");
  await expect(calendar).toBeVisible();
  const calendarLayout = await calendar.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      clientWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(calendarLayout.left).toBeGreaterThanOrEqual(-1);
  expect(calendarLayout.right).toBeLessThanOrEqual(calendarLayout.clientWidth + 1);
  expect(calendarLayout.scrollWidth).toBeLessThanOrEqual(
    calendarLayout.clientWidth + 1,
  );
  await page.keyboard.press("Escape");
  await expect(calendar).toHaveCount(0);
});

test("image remove controls stay visible on touch devices", async ({
  page,
}) => {
  const image = await uploadImage(page.request);
  const title = `Mobile image ${Date.now()}`;
  const note = await createNote(
    page.request,
    title,
    `![pixel](/api/images/${image.id})`,
  );

  await page.goto(`/notes/${note.id}`);
  const detailRemove = page.getByRole("button", {
    name: /^Remove image 1:/,
  });
  await expect(detailRemove).toBeVisible();
  await expect
    .poll(async () => {
      const metrics = await detailRemove.evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        height: Math.round(element.getBoundingClientRect().height),
      }));
      return metrics.opacity === "1" && metrics.height >= 44;
    })
    .toBe(true);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await expect(page.getByRole("status").first()).toHaveText("1 note");
  const actionsTrigger = page
    .getByRole("button", { name: `Show actions for ${title}` })
    .first();
  await expect(actionsTrigger).toBeVisible();
  await actionsTrigger.tap();
  const menu = page.getByRole("menu", { name: `Actions for ${title}` });
  await menu.getByRole("menuitem", { name: "Edit" }).tap();
  await expect(page.locator("[data-note-editor-panel]")).toBeVisible();

  const editorRemove = page.getByRole("button", {
    name: /^Remove attached image 1:/,
  });
  await expect(editorRemove).toBeVisible();
  await expect
    .poll(async () => {
      const metrics = await editorRemove.evaluate((element) => ({
        opacity: getComputedStyle(element).opacity,
        height: Math.round(element.getBoundingClientRect().height),
      }));
      return metrics.opacity === "1" && metrics.height >= 44;
    })
    .toBe(true);
});

test("safe-area viewport and dialogs fit the visible phone area", async ({
  page,
}) => {
  await createNote(page.request, `Mobile safe area ${Date.now()}`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const viewportContent = await page
    .locator('meta[name="viewport"]')
    .getAttribute("content");
  expect(viewportContent).toContain("viewport-fit=cover");

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Open command palette" }).tap();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();

  const paletteState = await page.evaluate(() => {
    const element = document.querySelector("[data-command-palette]");
    const rect = element?.getBoundingClientRect();
    const viewport = window.visualViewport;
    return {
      bodyOverflow: document.body.style.overflow,
      rect: rect ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } : null,
      viewport: viewport
        ? {
            top: viewport.offsetTop,
            bottom: viewport.offsetTop + viewport.height,
            left: viewport.offsetLeft,
            right: viewport.offsetLeft + viewport.width,
          }
        : null,
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });

  expect(paletteState.bodyOverflow).toBe("hidden");
  expect(paletteState.rect).not.toBeNull();
  expect(paletteState.viewport).not.toBeNull();
  expect(paletteState.rect!.top).toBeGreaterThanOrEqual(paletteState.viewport!.top - 1);
  expect(paletteState.rect!.bottom).toBeLessThanOrEqual(paletteState.viewport!.bottom + 1);
  expect(paletteState.rect!.left).toBeGreaterThanOrEqual(paletteState.viewport!.left - 1);
  expect(paletteState.rect!.right).toBeLessThanOrEqual(paletteState.viewport!.right + 1);
  expect(paletteState.scrollWidth).toBeLessThanOrEqual(paletteState.clientWidth + 1);

  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("recent notes fit inside the mobile command palette", async ({ page }) => {
  const stamp = Date.now();
  const title = `Recent notes ${stamp} with a deliberately long title that must not stretch the palette`;
  await createNote(page.request, title, "Body", [
    `long-tag-${stamp}`,
    `another-tag-${stamp}`,
  ]);

  await page.goto("/notes");
  await expect(page.getByRole("heading", { name: "My Notes" })).toBeVisible();
  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Open command palette" }).tap();

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await expect(palette.getByText("Recent notes", { exact: true })).toBeVisible();

  const option = palette.getByRole("option", { name: new RegExp(`Recent notes ${stamp}`) });
  await expect(option).toBeVisible();

  const metrics = await option.evaluate((element) => {
    const paletteElement = element.closest("[data-command-palette]") as HTMLElement | null;
    const paletteRect = paletteElement?.getBoundingClientRect();
    const rowRect = element.getBoundingClientRect();
    const [label, hint] = Array.from(element.children) as HTMLElement[];
    const labelRect = label.getBoundingClientRect();
    const hintRect = hint.getBoundingClientRect();

    return {
      rowInsidePalette: paletteRect
        ? rowRect.left >= paletteRect.left - 1 &&
          rowRect.right <= paletteRect.right + 1
        : false,
      stacked: hintRect.top >= labelRect.bottom - 1,
      rowScrollWidth: element.scrollWidth,
      rowClientWidth: element.clientWidth,
      paletteScrollWidth: paletteElement?.scrollWidth ?? 0,
      paletteClientWidth: paletteElement?.clientWidth ?? 0,
      documentScrollWidth: document.documentElement.scrollWidth,
      documentClientWidth: document.documentElement.clientWidth,
    };
  });

  expect(metrics.rowInsidePalette).toBe(true);
  expect(metrics.stacked).toBe(true);
  expect(metrics.rowScrollWidth).toBeLessThanOrEqual(metrics.rowClientWidth + 1);
  expect(metrics.paletteScrollWidth).toBeLessThanOrEqual(
    metrics.paletteClientWidth + 1,
  );
  expect(metrics.documentScrollWidth).toBeLessThanOrEqual(
    metrics.documentClientWidth + 1,
  );
});

test("dialogs follow a shrunk visual viewport", async ({ page, browserName }) => {
  test.skip(
    browserName === "webkit",
    "WebKit is exercised with real device metrics in the other mobile tests.",
  );

  await createNote(page.request, `Mobile visual viewport ${Date.now()}`, "Body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.evaluate(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    Object.defineProperty(viewport, "height", { configurable: true, value: 420 });
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 80 });
    viewport.dispatchEvent(new Event("resize"));
  });

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Open command palette" }).tap();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();

  const box = await palette.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(79);
  expect(box!.y + box!.height).toBeLessThanOrEqual(501);
});

test("filter menu scrolls without widening the page", async ({ page }) => {
  const stamp = Date.now();
  const tags = Array.from({ length: 10 }, (_, index) => `chip-${stamp}-${index}`);
  await createNote(page.request, `Mobile chips ${stamp}`, "Body", tags);
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const menu = await openFilterMenu(page);
  const metrics = await menu.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

  const lastTag = menu.getByRole("button", { name: `Filter by tag ${tags[9]}` });
  await lastTag.scrollIntoViewIfNeeded();
  await lastTag.tap();
  await expect(lastTag).toHaveAttribute("aria-pressed", "true");

  const pageMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);
});

test("note action menu and metadata fit a phone", async ({ page }) => {
  const title = `Mobile toolbar ${Date.now()}`;
  const note = await createNote(page.request, title, "Body");
  await page.goto(`/notes/${note.id}`);

  const toolbar = page.getByRole("toolbar", { name: "Note actions" });
  const toolbarMetrics = await toolbar.evaluate((element) => ({
    width: Math.round(element.getBoundingClientRect().width),
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(toolbarMetrics.width).toBeLessThanOrEqual(320);
  expect(toolbarMetrics.scrollWidth).toBeLessThanOrEqual(
    toolbarMetrics.clientWidth + 1,
  );

  const menu = await openNoteActions(page);
  const menuMetrics = await menu.evaluate((element) => ({
    width: Math.round(element.getBoundingClientRect().width),
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(menuMetrics.width).toBeLessThanOrEqual(320);
  expect(menuMetrics.scrollHeight).toBeGreaterThan(menuMetrics.clientHeight);

  await menu.getByRole("button", { name: "Pin", exact: true }).tap();
  await expect(
    menu.getByRole("button", { name: "Unpin", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  const dates = page.locator("[data-note-date]");
  await expect(dates).toHaveCount(2);
  await expect(dates.first()).toContainText(String(new Date().getFullYear()));

  const pageMetrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(pageMetrics.scrollWidth).toBeLessThanOrEqual(pageMetrics.clientWidth + 1);
});

test("task badges keep note card content inside a 320px phone", async ({
  page,
}) => {
  const title = `Mobile task card ${Date.now()}`;
  await createNote(page.request, title, "Mobile task body", [
    "type/task",
    "status/doing",
    "priority/high",
    "due/2026-12-01T11:30",
    "remind/2026-12-01T11:00",
    "recur/weekly",
    "snooze/1h",
    "release",
  ]);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await expect(page.getByRole("status").first()).toHaveText("1 note");

  const card = page.locator('[data-slot="card"]').first();
  await expect(card.locator("[data-task-summary]")).toContainText("In progress");
  await expect(card.locator("[data-task-summary]")).toContainText("High priority");

  const metrics = await card.evaluate((node) => {
    const cardElement = node as HTMLElement;
    const find = (selector: string) =>
      cardElement.querySelector<HTMLElement>(selector);
    const body = find("[data-note-card-body]");
    const summary = find("[data-task-summary]");
    const meta = find("[data-note-card-meta]");
    const excerpt = find("[data-note-card-excerpt]");
    const footer = find("[data-note-card-footer]");
    return {
      cardHeight: Math.round(cardElement.getBoundingClientRect().height),
      bodyFitsVertically: body
        ? body.scrollHeight <= body.clientHeight + 1
        : false,
      bodyFitsHorizontally: body
        ? body.scrollWidth <= body.clientWidth + 1
        : false,
      summaryHeight: summary
        ? Math.round(summary.getBoundingClientRect().height)
        : 0,
      metaHasText: (meta?.textContent?.trim().length ?? 0) > 0,
      excerptHasText: (excerpt?.textContent?.trim().length ?? 0) > 0,
      footerEndsInsideCard: footer
        ? footer.getBoundingClientRect().bottom <=
          cardElement.getBoundingClientRect().bottom + 1
        : false,
      documentOverflows:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
    };
  });

  expect(metrics.cardHeight).toBe(384);
  expect(metrics.bodyFitsVertically).toBe(true);
  expect(metrics.bodyFitsHorizontally).toBe(true);
  expect(metrics.summaryHeight).toBeLessThanOrEqual(24);
  expect(metrics.metaHasText).toBe(true);
  expect(metrics.excerptHasText).toBe(true);
  expect(metrics.footerEndsInsideCard).toBe(true);
  expect(metrics.documentOverflows).toBe(false);
});

test.describe("signed-out auth header", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("auth routes fit a 320px phone", async ({ page }) => {
    // Mobile WebKit can spend most of the default budget on the two auth
    // navigations; give the layout assertions room without weakening them.
    test.setTimeout(60_000);

    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      const metrics = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        visualScale: window.visualViewport?.scale ?? 1,
      }));

      expect(
        metrics.scrollWidth,
        `${path}: ${JSON.stringify(metrics)}`,
      ).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(metrics.visualScale).toBeGreaterThanOrEqual(0.99);
    }
  });
});
