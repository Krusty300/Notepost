import { expect, test, type APIRequestContext } from "@playwright/test";

import { createNote, waitForNotesGrid } from "./helpers";

type TaggedNote = {
  id: string;
  tags: string[];
};

async function getNote(request: APIRequestContext, id: string) {
  const response = await request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as TaggedNote;
}

test("tag manager renames and merges tags with revision snapshots", async ({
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

  await page.getByRole("button", { name: "Manage tags" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage tags" });
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("Tag to change").selectOption({ label: `#${source}` });
  await dialog.getByLabel("New name").fill(renamed);
  await dialog.getByRole("button", { name: "Rename tag" }).click();
  await expect(dialog).toHaveCount(0);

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
  await expect(
    page.getByRole("button", { name: `Filter by tag ${renamed}` }),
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

  await page.getByRole("button", { name: "Manage tags" }).click();
  await dialog.getByLabel("Tag to change").selectOption({
    label: `#${mergeSource}`,
  });
  await dialog.getByLabel("Merge into").check();
  await dialog.getByLabel("Merge target").selectOption({
    label: `#${mergeTarget}`,
  });
  await dialog.getByRole("button", { name: "Merge tags" }).click();
  await expect(dialog).toHaveCount(0);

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

test("command palette opens from the keyboard and supports arrow navigation", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);

  const trigger = page.getByRole("button", { name: "Open command palette" });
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
  await expect(trigger).toBeFocused();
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
  await editor.getByLabel("Insert template").selectOption({
    label: "Project brief",
  });

  await expect(editor.getByLabel("Title")).toHaveValue(title);
  await expect(editor.getByLabel("Content")).toHaveValue(/Existing notes/);
  await expect(editor.getByLabel("Content")).toHaveValue(/## Goal/);
  await expect(editor.getByLabel("Tags")).toHaveValue(
    "work, ideas, project, planning",
  );

  await editor.getByRole("button", { name: "Add note" }).click();
  await expect(editor).toHaveCount(0);

  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: title },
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
