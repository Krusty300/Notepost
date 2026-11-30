import {
  expect as baseExpect,
  test,
  type Locator,
  type Page,
} from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  createNotebook,
  openFilterMenu,
  waitForNotesGrid,
} from "./helpers";

// WebKit mobile emulation and the API-backed setup are slow enough that the
// default five-second assertion timeout produces false negatives here.
const expect = baseExpect.configure({ timeout: 15_000 });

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

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
    visualScale: window.visualViewport?.scale ?? 1,
  }));

  expect(
    metrics.scrollWidth,
    `${label}: ${JSON.stringify(metrics)}`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.visualScale, label).toBeGreaterThanOrEqual(0.99);
}

async function expectTouchTarget(locator: Locator, label: string) {
  // offset* ignores the popover's entry scale transform, which can still be
  // running when WebKit measures the freshly opened filter menu.
  const metrics = await locator.evaluate((element) => {
    const target = element as HTMLElement;
    return {
      width: target.offsetWidth,
      height: target.offsetHeight,
    };
  });

  expect(metrics.width, `${label} width`).toBeGreaterThanOrEqual(44);
  expect(metrics.height, `${label} height`).toBeGreaterThanOrEqual(44);
}

async function expectInsideVisualViewport(page: Page, locator: Locator) {
  const visual = await page.evaluate(() => ({
    left: window.visualViewport?.offsetLeft ?? 0,
    top: window.visualViewport?.offsetTop ?? 0,
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  }));
  const box = await locator.boundingBox();

  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(visual.left - 1);
  expect(box!.y).toBeGreaterThanOrEqual(visual.top - 1);
  expect(box!.x + box!.width).toBeLessThanOrEqual(
    visual.left + visual.width + 1,
  );
  expect(box!.y + box!.height).toBeLessThanOrEqual(
    visual.top + visual.height + 1,
  );
}

for (const viewport of VIEWPORTS) {
  test(`notebook controls fit a ${viewport.label}`, async ({ page }) => {
    // WebKit mobile emulation is substantially slower than Chromium here, and
    // the flow creates real notebook/note records through the API.
    test.setTimeout(120_000);

    const stamp = `${Date.now()}-${viewport.width}`;
    const name = `Mobile ${stamp}`;
    const notebook = await createNotebook(page.request, name);
    const note = await createNote(
      page.request,
      `Mobile notebook note ${stamp}`,
      "Body",
      [],
      notebook.id,
    );

    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/notes");
    await waitForNotesGrid(page);
    await expectNoHorizontalOverflow(page, viewport.label);

    const filterMenu = await openFilterMenu(page);
    const chip = filterMenu.getByRole("button", {
      name: `Filter by notebook ${name}`,
    });
    await expectTouchTarget(chip, "notebook filter row");
    await chip.tap();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expectNoHorizontalOverflow(page, `${viewport.label} filtered`);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "More actions" }).tap();
    const menu = page.getByRole("dialog", { name: "More actions" });
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "Manage notebooks" }).click();
    await expect(page).toHaveURL(/\/notes\?organize=notebooks$/);
    await expectNoHorizontalOverflow(page, `${viewport.label} manage drawer`);

    const createTrigger = page.getByRole("button", { name: "New notebook" });
    await expectTouchTarget(createTrigger, "new notebook trigger");

    const drawer = page.getByRole("dialog", { name: "Organize notes" });
    const searchBox = drawer.getByRole("searchbox", {
      name: "Search notebooks",
    });
    const searchRect = await searchBox.boundingBox();
    const createRect = await createTrigger.boundingBox();
    expect(searchRect, `${viewport.label} notebook search`).not.toBeNull();
    expect(createRect, `${viewport.label} new notebook button`).not.toBeNull();
    expect(Math.abs(searchRect!.y - createRect!.y)).toBeLessThan(12);

    await createTrigger.tap();

    const dialog = page.getByRole("dialog", { name: "New notebook" });
    await expect(dialog).toBeVisible();
    await expectInsideVisualViewport(page, dialog);
    await expectNoHorizontalOverflow(page, `${viewport.label} form`);
    await expect
      .poll(async () =>
        page.evaluate(() => document.body.style.overflow === "hidden"),
      )
      .toBe(true);

    const input = dialog.getByLabel("Notebook name");
    const add = dialog.getByRole("button", { name: "Create notebook" });
    await expectTouchTarget(input, "new notebook name");
    await expectTouchTarget(add, "create notebook");

    const secondName = `Mobile new ${stamp}`;
    await input.fill(secondName);
    await add.tap();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.locator("[data-notebook-row]").filter({ hasText: secondName }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page, `${viewport.label} created notebook`);

    // The nested form releases its lock, but the organization drawer remains
    // modal until it is closed explicitly.
    await expect
      .poll(async () =>
        page.evaluate(() => document.body.style.overflow === "hidden"),
      )
      .toBe(true);

    await drawer
      .getByRole("button", { name: "Close organization drawer" })
      .tap();
    await expect(drawer).toHaveCount(0);
    await expect
      .poll(async () =>
        page.evaluate(() => document.body.style.overflow !== "hidden"),
      )
      .toBe(true);

    await page.goto("/notes");
    await waitForNotesGrid(page);
    await page.getByRole("button", { name: "New note" }).tap();
    const editorNotebook = page.getByRole("combobox", {
      name: "Notebook",
      exact: true,
    });
    await expectTouchTarget(editorNotebook, "editor notebook select");
    await chooseComboboxOption(page, editorNotebook, name);
    await page.getByRole("button", { name: "Close editor" }).tap();

    const noteCheckbox = page.getByRole("checkbox", {
      name: `Select ${note.title}`,
    });
    await noteCheckbox.click();
    await expect(noteCheckbox).toBeChecked();
    const bulkActions = page.getByRole("group", { name: "Bulk actions" });
    const bulkNotebook = bulkActions.getByRole("combobox", {
      name: "Notebook for selected notes",
    });
    const move = bulkActions.getByRole("button", { name: "Move", exact: true });
    await expectTouchTarget(bulkNotebook, "bulk notebook select");
    await expectTouchTarget(move, "bulk move");
    await expectNoHorizontalOverflow(page, `${viewport.label} bulk actions`);
  });
}
