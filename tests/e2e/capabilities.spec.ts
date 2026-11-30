import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  openFilterMenu,
  openNotesMenu,
  waitForNotesGrid,
} from "./helpers";

type TaggedNote = {
  id: string;
  tags: string[];
};

async function getNote(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as TaggedNote;
}

test("organize drawer renames and merges tags with revision snapshots", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const source = `source-${stamp}`;
  const renamed = `renamed-${stamp}`;
  const unrelated = `unrelated-${stamp}`;
  const mergeSource = `merge-source-${stamp}`;
  const mergeTarget = `merge-target-${stamp}`;

  const first = await createNote(
    page.request,
    `Tag rename one ${stamp}`,
    "Body",
    [source, unrelated],
  );
  const second = await createNote(
    page.request,
    `Tag rename two ${stamp}`,
    "Body",
    [source],
  );
  await createNote(page.request, `Tag merge one ${stamp}`, "Body", [
    mergeSource,
    mergeTarget,
  ]);
  const fourth = await createNote(
    page.request,
    `Tag merge two ${stamp}`,
    "Body",
    [mergeSource],
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Manage tags" }).click();
  await expect(page).toHaveURL(/\/notes\?organize=tags$/);
  await expect(page.getByRole("heading", { name: "Manage tags" })).toBeVisible();

  await page.getByRole("button", { name: `Edit tag ${source}` }).click();
  const editDialog = page.getByRole("dialog", { name: "Edit tag" });
  await expect(editDialog).toBeVisible();
  await editDialog.getByLabel("Tag name").fill(renamed);
  await editDialog.getByRole("button", { name: "Save tag" }).click();
  await expect(editDialog).toHaveCount(0);

  await expect
    .poll(async () => {
      const notes = await Promise.all([
        getNote(page.request, first.id),
        getNote(page.request, second.id),
      ]);
      return notes.every(
        (note) =>
          note.tags.includes(renamed) &&
          !note.tags.some((tag) => tag.toLowerCase() === source),
      );
    })
    .toBe(true);
  expect((await getNote(page.request, first.id)).tags).toContain(unrelated);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  const filterMenu = await openFilterMenu(page);
  await expect(
    filterMenu.getByRole("button", { name: `Filter by tag ${renamed}` }),
  ).toBeVisible();

  const historyResponse = await page.request.get(
    `/api/notes/${first.id}/revisions`,
  );
  expect(historyResponse.ok(), await historyResponse.text()).toBeTruthy();
  const history = (await historyResponse.json()) as {
    revisions: Array<{ tags: string[] }>;
  };
  expect(
    history.revisions.some((revision) => revision.tags.includes(source)),
  ).toBe(true);

  await page.goto("/notes/tags");
  await page.getByRole("button", { name: `Merge tag ${mergeSource}` }).click();
  const mergeDialog = page.getByRole("dialog", { name: "Merge tags" });
  await expect(mergeDialog).toBeVisible();
  await chooseComboboxOption(
    page,
    mergeDialog.getByLabel("Merge into"),
    `#${mergeTarget}`,
  );
  await mergeDialog.getByRole("button", { name: "Merge tags" }).click();
  await expect(mergeDialog).toHaveCount(0);

  await expect
    .poll(async () => {
      const note = await getNote(page.request, fourth.id);
      return (
        note.tags.includes(mergeTarget) &&
        !note.tags.some((tag) => tag.toLowerCase() === mergeSource)
      );
    })
    .toBe(true);
});

test("tag color picker works in the create and edit forms", async ({ page }) => {
  const stamp = Date.now();
  const name = `color-${stamp}`;
  await createNote(page.request, `Color seed ${stamp}`, "Body");

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const menu = await openNotesMenu(page);
  await menu.getByRole("button", { name: "Manage tags" }).click();
  const drawer = page.getByRole("dialog", { name: "Organize notes" });

  await drawer.getByRole("button", { name: "New tag" }).click();
  const createDialog = page.getByRole("dialog", { name: "New tag" });
  await expect(createDialog).toBeVisible();

  const createPicker = createDialog.getByRole("radiogroup", { name: "Color" });
  await expect(createPicker.getByRole("radio", { name: "No color" })).toBeChecked();
  await createPicker.getByRole("radio", { name: "Amber" }).check();
  await expect(createPicker.getByRole("radio", { name: "Amber" })).toBeChecked();

  await createDialog.getByLabel("Tag name").fill(name);
  await createDialog.getByRole("button", { name: "Create tag" }).click();
  await expect(createDialog).toHaveCount(0);

  const editTrigger = drawer.getByRole("button", { name: `Edit tag ${name}` });
  await expect(editTrigger).toBeVisible();
  await editTrigger.click();

  const editDialog = page.getByRole("dialog", { name: "Edit tag" });
  await expect(editDialog.getByRole("radio", { name: "Amber" })).toBeChecked();
  await editDialog.getByRole("radio", { name: "Rose" }).check();
  await editDialog.getByRole("button", { name: "Save tag" }).click();
  await expect(editDialog).toHaveCount(0);

  await editTrigger.click();
  await expect(
    page
      .getByRole("dialog", { name: "Edit tag" })
      .getByRole("radio", { name: "Rose" }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
});

test("command palette opens from the keyboard and supports arrow navigation", async ({
  page,
}) => {
  await createNote(page.request, `Palette navigation ${Date.now()}`, "Body");

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const menu = await openNotesMenu(page);
  const trigger = menu.getByRole("button", { name: "Open command palette" });
  await trigger.focus();
  await page.keyboard.press("Enter");

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  const search = palette.getByRole("combobox", {
    name: "Search commands and notes",
  });
  await expect(search).toBeFocused();

  const options = palette.getByRole("option");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  await expect(page.getByRole("button", { name: "More actions" })).toBeFocused();
});

test("command palette searches notes and opens the selected note", async ({
  page,
}) => {
  const title = `Palette target ${Date.now()}`;
  await createNote(page.request, title, "Palette body");

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.keyboard.press("Control+k");

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill(title);

  const match = palette.getByRole("option", { name: new RegExp(title) });
  await expect(match).toBeVisible();
  await page.keyboard.press("Enter");

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.getByLabel("Title")).toHaveValue(title);
});

test("recent note rows fit the command palette on desktop", async ({ page }) => {
  const stamp = String(Date.now());
  const title = `Palette layout ${stamp} with a deliberately long title that must not stretch the palette`;
  await createNote(page.request, title, "Body", [
    `long-tag-${stamp}`,
    `another-tag-${stamp}`,
  ]);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.keyboard.press("Control+k");

  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  const option = palette.getByRole("option", { name: new RegExp(`Palette layout ${stamp}`) });
  await expect(option).toBeVisible();

  const metrics = await option.evaluate((element) => {
    const paletteElement = element.closest(
      "[data-command-palette]",
    ) as HTMLElement | null;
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
      inline: hintRect.left >= labelRect.right - 1,
      rowScrollWidth: element.scrollWidth,
      rowClientWidth: element.clientWidth,
      paletteScrollWidth: paletteElement?.scrollWidth ?? 0,
      paletteClientWidth: paletteElement?.clientWidth ?? 0,
      documentScrollWidth: document.documentElement.scrollWidth,
      documentClientWidth: document.documentElement.clientWidth,
    };
  });

  expect(metrics.rowInsidePalette).toBe(true);
  expect(metrics.inline).toBe(true);
  expect(metrics.rowScrollWidth).toBeLessThanOrEqual(metrics.rowClientWidth + 1);
  expect(metrics.paletteScrollWidth).toBeLessThanOrEqual(
    metrics.paletteClientWidth + 1,
  );
  expect(metrics.documentScrollWidth).toBeLessThanOrEqual(
    metrics.documentClientWidth + 1,
  );
});

test("note templates append to a draft and save with merged tags", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `Template ${stamp}`;

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Content").fill("Existing notes");
  await editor.getByLabel("Tags").fill("#work, ideas");
  await chooseComboboxOption(
    page,
    editor.getByLabel("Insert template"),
    "Project brief",
    { exact: false },
  );

  await expect(editor.getByLabel("Title")).toHaveValue(title);
  await expect(editor.getByLabel("Content")).toHaveValue(/Existing notes/);
  await expect(editor.getByLabel("Content")).toHaveValue(/## Goal/);
  await expect(editor.getByLabel("Tags")).toHaveValue(
    "work, ideas, project, planning",
  );

  await editor
    .getByRole("button", { name: /^(Add note|Save changes)$/ })
    .click();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);

  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: title, limit: "50" },
      });
      const data = (await response.json()) as {
        notes: Array<{ title: string; tags: string[] }>;
      };
      return data.notes.some(
        (note) =>
          note.title === title &&
          ["work", "ideas", "project", "planning"].every((tag) =>
            note.tags.includes(tag),
          ),
      );
    })
    .toBe(true);
});

test("slash commands replace the typed token", async ({ page }) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");
  await content.fill("/");

  const menu = editor.getByRole("listbox", { name: "Slash commands" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option").first()).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");

  await expect(content).toHaveValue("- [x] ");
  await expect(menu).toHaveCount(0);
});

test("formatting toolbar wraps and prefixes the current selection", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");
  const toolbar = editor.getByRole("toolbar", { name: "Text formatting" });

  await content.fill("hello");
  await content.selectText();
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await expect(content).toHaveValue("**hello**");

  await content.fill("one\ntwo");
  await content.selectText();
  await toolbar.getByRole("button", { name: "Bulleted list" }).click();
  await expect(content).toHaveValue("- one\n- two");
});
