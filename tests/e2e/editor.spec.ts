import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid } from "./helpers";

const MARKDOWN = [
  "# Editor modes",
  "",
  "A paragraph with **bold** text, a [link](https://example.com), and a table.",
  "",
  "- one",
  "- two",
  "",
  "| A | B |",
  "| - | - |",
  "| 1 | 2 |",
].join("\n");

async function openEditor(page: Page): Promise<Locator> {
  await createNote(page.request, `Editor seed ${Date.now()}`, "Seed body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Title").fill("Editor modes");
  await editor.getByLabel("Content").fill(MARKDOWN);
  return editor;
}

function modeButton(editor: Locator, name: string) {
  return editor.getByRole("button", { name, exact: true });
}

async function openExistingNoteEditor(page: Page, title: string) {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await page.getByRole("button", { name: `Show actions for ${title}` }).click();
  await page
    .getByRole("menu", { name: `Actions for ${title}` })
    .getByRole("menuitem", { name: "Edit" })
    .click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  return editor;
}

type DraftSeed = {
  title: string;
  content: string;
  tags?: string;
  editingId?: string | null;
  updatedAt?: string | null;
};

async function seedDraft(page: Page, draft: DraftSeed) {
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    {
      key: "notes-app:draft",
      value: JSON.stringify({ ...draft, tags: draft.tags ?? "" }),
    },
  );
}

async function fetchNoteUpdatedAt(
  request: APIRequestContext,
  id: string,
): Promise<string> {
  const response = await request.get(`/api/notes/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  const note = (await response.json()) as { updatedAt: string };
  return note.updatedAt;
}

test("editor modes switch content and expose pressed state", async ({ page }) => {
  const editor = await openEditor(page);
  const textarea = editor.getByLabel("Content");

  await expect(textarea).toHaveAttribute("maxlength", "20000");
  await expect(textarea).toHaveAttribute("aria-describedby", "note-content-help");
  await expect(editor.locator("#note-content-help")).toBeVisible();

  for (const mode of ["Write", "Preview", "Split"] as const) {
    const button = modeButton(editor, mode);
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    for (const other of ["Write", "Preview", "Split"] as const) {
      if (other !== mode) {
        await expect(modeButton(editor, other)).toHaveAttribute(
          "aria-pressed",
          "false",
        );
      }
    }
  }

  await expect(
    editor.getByRole("group", { name: "Editor mode" }),
  ).toBeVisible();
  const image = modeButton(editor, "Image");
  await expect(image).toBeVisible();
  expect(await image.getAttribute("aria-pressed")).toBeNull();

  await modeButton(editor, "Preview").click();
  await expect(textarea).toHaveCount(0);
  await expect(editor.getByText("Editor modes").first()).toBeVisible();
  await modeButton(editor, "Write").click();
  await expect(textarea).toBeVisible();
  await expect(textarea).toHaveValue(MARKDOWN);
});

test("split places the write and preview panes in two desktop columns", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const editor = await openEditor(page);
  await modeButton(editor, "Split").click();

  const content = editor.locator('[data-editor-mode="split"]');
  const layout = await content.evaluate((root) => {
    const columns = getComputedStyle(root)
      .gridTemplateColumns.split(" ")
      .filter(Boolean);
    return {
      columns: columns.length,
      panes: Array.from(root.children).map((pane) => {
        const rect = pane.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width };
      }),
    };
  });

  expect(layout.columns).toBe(2);
  expect(layout.panes).toHaveLength(2);
  expect(layout.panes[0].width).toBeGreaterThan(200);
  expect(layout.panes[1].width).toBeGreaterThan(200);
  expect(Math.abs(layout.panes[0].y - layout.panes[1].y)).toBeLessThan(12);
  expect(Math.abs(layout.panes[0].x - layout.panes[1].x)).toBeGreaterThan(200);

  const previewScroll = await content
    .locator(".markdown-preview")
    .first()
    .evaluate((element) => getComputedStyle(element).maxHeight);
  expect(previewScroll).toBe("224px");
});

test("save errors render as a focused alert inside the editor", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await editor.getByLabel("Title").fill("");

  await editor.getByRole("button", { name: "Add note" }).click();

  const alert = editor.getByRole("alert");
  await expect(alert).toHaveText("A title is required.");
  await expect(alert).toBeFocused();
  await expect(page.locator('main > p[role="alert"]')).toHaveCount(0);
});

test("closing the editor keeps the draft until it is explicitly discarded", async ({
  page,
}) => {
  const editor = await openEditor(page);
  const drawer = page.locator("[data-note-editor]");
  await editor.getByLabel("Title").fill("Kept draft title");

  await page.keyboard.press("Escape");
  await expect(drawer).toHaveAttribute("data-state", "closed");
  await page.getByRole("button", { name: "Continue note" }).click();
  await expect(editor.getByLabel("Title")).toHaveValue("Kept draft title");

  await editor.getByRole("button", { name: "Collapse editor" }).click();
  await expect(drawer).toHaveAttribute("data-state", "closed");
  await page.getByRole("button", { name: "Continue note" }).click();
  await expect(editor.getByLabel("Title")).toHaveValue("Kept draft title");

  await editor.getByRole("button", { name: "Discard draft" }).click();
  await expect(drawer).toHaveAttribute("data-state", "closed");
  await page.getByRole("button", { name: "New note" }).click();
  await expect(editor.getByLabel("Title")).toHaveValue("");
  await expect(editor.getByLabel("Content")).toHaveValue("");
});

test("image removal is staged until save, undoable, and has editable alt text", async ({
  page,
}) => {
  const image = await uploadImage(page.request);
  const title = `Staged image ${Date.now()}`;
  await createNote(
    page.request,
    title,
    `![pixel](/api/images/${image.id})\n\nBody text`,
  );

  const editor = await openExistingNoteEditor(page, title);
  const content = editor.getByLabel("Content");
  const reference = `/api/images/${image.id}`;

  await expect(editor.getByLabel("Alt text for image 1")).toHaveValue("pixel");
  await editor.getByLabel("Alt text for image 1").fill("Descriptive alt");
  expect(await content.inputValue()).toContain(
    `![Descriptive alt](${reference})`,
  );

  await editor
    .getByRole("button", { name: /^Remove attached image 1:/ })
    .click();
  expect(await content.inputValue()).not.toContain(reference);
  await expect(
    editor.getByRole("button", { name: "Undo image removals" }),
  ).toBeVisible();
  expect((await page.request.get(reference)).status()).toBe(200);

  await editor.getByRole("button", { name: "Undo image removals" }).click();
  expect(await content.inputValue()).toContain(
    `![Descriptive alt](${reference})`,
  );
  await expect(
    editor.getByRole("button", { name: "Undo image removals" }),
  ).toHaveCount(0);

  await editor
    .getByRole("button", { name: /^Remove attached image 1:/ })
    .click();
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("[data-note-editor]")).toHaveAttribute(
    "data-state",
    "closed",
  );
  // The blob stays in the library because the note revision still references
  // it; only the note's attachment was removed.
  expect((await page.request.get(reference)).status()).toBe(200);
});

test("slash menu follows the caret out of and back into a token", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");
  const menu = editor.getByRole("listbox", { name: "Slash commands" });

  await content.fill("/task");
  await expect(menu).toBeVisible();

  await content.press("Space");
  await expect(content).toHaveValue("/task ");
  await expect(menu).toHaveCount(0);

  await content.press("ArrowLeft");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option", { name: /task/ })).toBeVisible();
});

test("near-limit warning appears without making the counter chatty", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");
  const counter = editor.locator("[data-note-length]");
  const warning = editor.locator("#note-content-limit");

  await expect(counter).not.toHaveAttribute("aria-live", "polite");
  await expect(warning).toHaveCount(0);

  await content.fill("x".repeat(19_750));

  await expect(warning).toHaveAttribute("role", "status");
  await expect(warning).toContainText("Approaching the content limit.");
  await expect(warning).toContainText("250 characters left.");
  await expect(content).toHaveAttribute(
    "aria-describedby",
    "note-content-help note-content-limit",
  );
});

test("formatting shortcuts work without opening the command palette", async ({
  page,
}) => {
  // Global setup creates a fresh user, so seed a note to hydrate the grid.
  await createNote(page.request, `Formatting seed ${Date.now()}`, "Seed body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");

  await content.fill("hello");
  await expect(content).toHaveValue("hello");
  await content.selectText();
  await content.press("Control+b");
  await expect(content).toHaveValue("**hello**");

  await content.fill("hello");
  await expect(content).toHaveValue("hello");
  await content.selectText();
  await content.press("Control+i");
  await expect(content).toHaveValue("_hello_");

  await content.fill("Docs");
  await expect(content).toHaveValue("Docs");
  await content.selectText();
  await content.press("Control+k");

  const dialog = page.locator("[data-link-dialog]");
  await expect(dialog).toBeVisible();
  await expect(page.locator("[data-command-palette]")).toHaveCount(0);
  await dialog.getByLabel("URL").fill("example.com");
  await dialog.getByLabel("Link text").fill("Docs site");
  await dialog.getByRole("button", { name: "Insert link" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(content).toHaveValue("[Docs site](https://example.com)");
  await expect(content).toBeFocused();
});

test("editor header exposes pin, duplicate, share, and history actions", async ({
  page,
}) => {
  const title = `Editor actions ${Date.now()}`;
  await createNote(page.request, title, "Action body");
  await openExistingNoteEditor(page, title);

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const pin = editor.getByRole("button", { name: "Pin note" });
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await pin.click();
  await expect(editor.getByRole("button", { name: "Unpin note" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await editor.getByRole("button", { name: "Duplicate note" }).click();
  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: `${title} (copy)` },
      });
      const data = (await response.json()) as {
        notes: Array<{ title: string }>;
      };
      return data.notes.some((note) => note.title === `${title} (copy)`);
    })
    .toBe(true);

  await editor.getByRole("button", { name: "Share note" }).click();
  const sharePanel = page.locator("[data-share-panel]");
  await expect(sharePanel).toBeVisible();
  await sharePanel.getByRole("button", { name: "Close share options" }).click();

  await editor
    .getByRole("button", { name: `Version history for ${title}` })
    .click();
  const history = page.locator("[data-note-history-dialog]");
  await expect(history).toBeVisible();
  await page.getByRole("button", { name: "Close version history" }).click();
  await expect(history).toHaveCount(0);
});

test("a recovered draft is announced and restored", async ({ page }) => {
  await seedDraft(page, {
    title: "Recovered title",
    content: "Recovered body",
    tags: "work",
  });

  await page.goto("/notes");
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();

  const banner = editor.locator("[data-recovered-draft]");
  await expect(banner).toHaveAttribute("role", "status");
  await expect(banner).toContainText("Draft recovered from this device.");
  await expect(editor.getByLabel("Title")).toHaveValue("Recovered title");
  await expect(editor.getByLabel("Content")).toHaveValue("Recovered body");
});

test("a recovered draft warns when its source note changed", async ({
  page,
}) => {
  const title = `Changed source ${Date.now()}`;
  const note = await createNote(page.request, title, "Original body");
  const originalUpdatedAt = await fetchNoteUpdatedAt(page.request, note.id);
  await new Promise((resolve) => setTimeout(resolve, 25));

  const patch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { title, content: "Saved body" },
  });
  expect(patch.ok(), await patch.text()).toBeTruthy();
  expect(await fetchNoteUpdatedAt(page.request, note.id)).not.toBe(
    originalUpdatedAt,
  );

  await seedDraft(page, {
    title: "Local draft title",
    content: "Local draft body",
    editingId: note.id,
    updatedAt: originalUpdatedAt,
  });

  await page.goto("/notes");
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();

  const banner = editor.locator("[data-recovered-draft]");
  await expect(banner).toHaveAttribute("role", "alert");
  await expect(banner).toContainText(
    "This note changed in another session after the draft was saved.",
  );
  await expect(editor.getByLabel("Content")).toHaveValue("Local draft body");

  await banner.getByRole("button", { name: "Use saved note" }).click();
  await expect(editor.getByLabel("Title")).toHaveValue(title);
  await expect(editor.getByLabel("Content")).toHaveValue("Saved body");
  await expect(banner).toHaveCount(0);
});

test("a recovered draft detaches from a deleted source note", async ({
  page,
}) => {
  const title = `Deleted source ${Date.now()}`;
  const note = await createNote(page.request, title, "Original body");
  const updatedAt = await fetchNoteUpdatedAt(page.request, note.id);

  const deletion = await page.request.delete(`/api/notes/${note.id}`);
  expect(deletion.ok(), await deletion.text()).toBeTruthy();

  await seedDraft(page, {
    title: "Local draft title",
    content: "Local draft body",
    editingId: note.id,
    updatedAt,
  });

  await page.goto("/notes");
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();

  const banner = editor.locator("[data-recovered-draft]");
  await expect(banner).toHaveAttribute("role", "alert");
  await expect(banner).toContainText(
    "The note this draft came from was deleted. It is now a new note draft.",
  );
  await expect(
    editor.getByRole("heading", { name: "New note" }),
  ).toBeVisible();
  await expect(editor.getByLabel("Content")).toHaveValue("Local draft body");
  await expect(editor.getByRole("button", { name: "Pin note" })).toHaveCount(0);
});

test.describe("mobile editor", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  test("split stacks below, has a clear label, and does not overflow", async ({
    page,
  }) => {
    const editor = await openEditor(page);
    await modeButton(editor, "Split").click();

    await expect(
      editor.getByText("Write + preview below", { exact: true }),
    ).toBeVisible();

    const layout = await editor.evaluate((root) => {
      const content = root.querySelector('[data-editor-mode="split"]');
      const panes = content
        ? Array.from(content.children).map((pane) => {
            const rect = pane.getBoundingClientRect();
            return { x: rect.x, y: rect.y };
          })
        : [];
      return {
        docWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        editorRight: root.getBoundingClientRect().right,
        columns: content
          ? getComputedStyle(content).gridTemplateColumns.split(" ").filter(Boolean)
              .length
          : 0,
        panes,
      };
    });

    expect(layout.scrollWidth).toBeLessThanOrEqual(layout.docWidth + 1);
    expect(layout.editorRight).toBeLessThanOrEqual(layout.docWidth + 1);
    expect(layout.columns).toBe(1);
    expect(layout.panes).toHaveLength(2);
    expect(layout.panes[1].y).toBeGreaterThan(layout.panes[0].y);

    const previewScroll = await editor
      .locator('[data-editor-mode="split"] .markdown-preview')
      .first()
      .evaluate((element) => getComputedStyle(element).maxHeight);
    expect(previewScroll).toBe("none");
  });

  test("mode and image buttons have larger touch targets", async ({ page }) => {
    const editor = await openEditor(page);
    const heights: Record<string, number> = {};

    for (const name of ["Image", "Write", "Preview", "Split"] as const) {
      const box = await modeButton(editor, name).boundingBox();
      expect(box, `${name} button should be visible`).not.toBeNull();
      heights[name] = box!.height;
    }

    expect(heights.Image).toBeGreaterThanOrEqual(36);
    for (const mode of ["Write", "Preview", "Split"] as const) {
      expect(heights[mode]).toBeGreaterThanOrEqual(32);
    }
  });
});
