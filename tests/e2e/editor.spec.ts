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

function submitButton(editor: Locator) {
  return editor.getByRole("button", { name: /^(Add note|Save changes)$/ });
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

async function findNoteId(
  request: APIRequestContext,
  title: string,
): Promise<string> {
  const response = await request.get("/api/notes", {
    params: { q: title, limit: "50" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const data = (await response.json()) as {
    notes: Array<{ id: string; title: string }>;
  };
  const id = data.notes.find((note) => note.title === title)?.id;
  expect(id).toBeTruthy();
  return id!;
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
  await expect(textarea).toHaveAttribute(
    "aria-describedby",
    "note-editor-content-help",
  );
  await expect(editor.locator("#note-editor-content-help")).toBeVisible();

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

test("title metadata and content are separate desktop scroll columns", async ({
  page,
}) => {
  const editor = await openEditor(page);
  await editor
    .getByLabel("Content")
    .fill(Array.from({ length: 80 }, (_, index) => `line ${index + 1}`).join("\n"));

  const layout = await editor.evaluate((root) => {
    const metadata = root.querySelector("[data-note-editor-metadata]");
    const content = root.querySelector("[data-note-editor-content-pane]");
    if (!metadata || !content) return null;
    const metaRect = metadata.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    return {
      sameRow: Math.abs(metaRect.top - contentRect.top) <= 2,
      sideBySide: metaRect.right <= contentRect.left + 2,
      metadataOverflow: getComputedStyle(metadata).overflowY,
      contentOverflow: getComputedStyle(content).overflowY,
    };
  });
  expect(layout).not.toBeNull();
  expect(layout!.sameRow).toBe(true);
  expect(layout!.sideBySide).toBe(true);
  expect(layout!.metadataOverflow).toBe("auto");
  expect(layout!.contentOverflow).toBe("auto");

  await editor
    .locator("[data-note-editor-content-pane]")
    .evaluate((element) => {
      element.scrollTop = 120;
    });
  const scrollTops = await editor.evaluate((root) => ({
    metadata: root.querySelector("[data-note-editor-metadata]")?.scrollTop ?? -1,
    content: root.querySelector("[data-note-editor-content-pane]")?.scrollTop ?? -1,
  }));
  expect(scrollTops.content).toBeGreaterThan(0);
  expect(scrollTops.metadata).toBe(0);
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

  await submitButton(editor).click();

  const alert = editor.getByRole("alert");
  await expect(alert).toHaveText("A title is required.");
  await expect(alert).toBeFocused();
  await expect(page.locator('main > p[role="alert"]')).toHaveCount(0);
});

test("closing the panel flushes pending edits before returning to the workspace", async ({
  page,
}) => {
  const editor = await openEditor(page);
  const title = `Flushed on close ${Date.now()}`;
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Content").fill("Saved while closing");

  await page.keyboard.press("Escape");
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);

  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: title, limit: "50" },
      });
      const data = (await response.json()) as {
        notes: Array<{ title: string; content: string }>;
      };
      return data.notes.find((note) => note.title === title)?.content;
    })
    .toBe("Saved while closing");

  await page.getByRole("button", { name: "New note" }).click();
  const reopened = page.getByRole("dialog", { name: "Note editor" });
  await expect(reopened.getByLabel("Title")).toHaveValue("");
  await expect(reopened.getByLabel("Content")).toHaveValue("");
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
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);

  const saved = await page.request.get("/api/notes", {
    params: { q: title, limit: "50" },
  });
  const data = (await saved.json()) as {
    notes: Array<{ content: string }>;
  };
  expect(data.notes[0]?.content).not.toContain(reference);

  // The blob stays in the library because the note revision still references
  // it; only the note's attachment was removed.
  expect((await page.request.get(reference)).status()).toBe(200);
});

test("slash menu follows the caret out of and back into a token", async ({
  page,
}) => {
  await createNote(page.request, `Slash seed ${Date.now()}`, "Seed body");
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  const content = editor.getByLabel("Content");
  const menu = editor.getByRole("listbox", { name: "Slash commands" });
  await expect(content).toBeEnabled();

  await content.click();
  await content.pressSequentially("/task");
  await expect(content).toHaveValue("/task");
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
  const warning = editor.locator("#note-editor-content-limit");

  await expect(counter).not.toHaveAttribute("aria-live", "polite");
  await expect(warning).toHaveCount(0);

  await content.fill("x".repeat(19_750));

  await expect(warning).toHaveAttribute("role", "status");
  await expect(warning).toContainText("Approaching the content limit.");
  await expect(warning).toContainText("250 characters left.");
  await expect(content).toHaveAttribute(
    "aria-describedby",
    "note-editor-content-help note-editor-content-limit",
  );
});

test("the word count sits above the textarea without the markdown hint copy", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await editor.getByLabel("Title").fill("Word count check");
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
  await editor.getByLabel("Content").fill("one two three");

  await expect(editor.getByText(/Markdown supported/)).toHaveCount(0);
  const counter = editor.locator("[data-note-length]");
  await expect.poll(() => counter.textContent()).toBe("3 words · 13/20,000");

  const layout = await editor.evaluate((root) => {
    const count = root.querySelector("[data-note-length]");
    const textarea = root.querySelector("textarea");
    if (!count || !textarea) return null;
    return {
      counterBottom: count.getBoundingClientRect().bottom,
      textareaTop: textarea.getBoundingClientRect().top,
    };
  });
  expect(layout).not.toBeNull();
  expect(layout!.counterBottom).toBeLessThanOrEqual(layout!.textareaTop + 1);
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
  await expect(content).toBeEnabled();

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
        params: { q: `${title} (copy)`, limit: "50" },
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
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();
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

  await page.goto(`/notes/new?draft=${encodeURIComponent(note.id)}`);
  const editor = page.locator("[data-note-editor]");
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

test("closing a recovered draft does not overwrite the saved note", async ({
  page,
}) => {
  const title = `Close recovered ${Date.now()}`;
  const note = await createNote(page.request, title, "Original body");
  const originalUpdatedAt = await fetchNoteUpdatedAt(page.request, note.id);
  await new Promise((resolve) => setTimeout(resolve, 25));

  const patch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { title, content: "Saved body" },
  });
  expect(patch.ok(), await patch.text()).toBeTruthy();

  await seedDraft(page, {
    title: "Local draft title",
    content: "Local draft body",
    editingId: note.id,
    updatedAt: originalUpdatedAt,
  });

  await page.goto(`/notes/new?draft=${encodeURIComponent(note.id)}`);
  const editor = page.locator("[data-note-editor]");
  await expect(editor.getByLabel("Content")).toHaveValue("Local draft body");
  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(page).toHaveURL(/\/notes$/);

  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${note.id}`);
      return ((await response.json()) as { content: string }).content;
    })
    .toBe("Saved body");
});

test("a draft for another note is not consumed by a new note panel", async ({
  page,
}) => {
  const other = await createNote(
    page.request,
    `Other draft ${Date.now()}`,
    "Other body",
  );
  await seedDraft(page, {
    title: "Foreign draft title",
    content: "Foreign draft body",
    editingId: other.id,
  });

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor.getByLabel("Title")).toHaveValue("");
  await expect(editor.locator("[data-recovered-draft]")).toHaveCount(0);

  const stored = await page.evaluate(() =>
    window.localStorage.getItem("notes-app:draft"),
  );
  expect(stored).toContain("Foreign draft title");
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

  await page.goto(`/notes/new?draft=${encodeURIComponent(note.id)}`);
  const editor = page.locator("[data-note-editor]");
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

test("the live panel saves edits automatically without an explicit submit", async ({
  page,
}) => {
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor.getByLabel("Title")).toHaveValue("");
  await expect(editor.getByLabel("Content")).toHaveValue("");

  const title = `Autosaved ${Date.now()}`;
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Content").fill("Saved by the debounce");
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();

  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: title, limit: "50" },
      });
      const data = (await response.json()) as {
        notes: Array<{ title: string; content: string }>;
      };
      return data.notes.find((note) => note.title === title)?.content;
    })
    .toBe("Saved by the debounce");
  // Autosave keeps the panel open; only the explicit button closes it.
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(1);
  await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
});

test("a note saved from the panel appears in the workspace without a refresh", async ({
  page,
}) => {
  const title = `Live panel note ${Date.now()}`;
  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);

  await page.getByRole("button", { name: "New note" }).click();
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Content").fill("Visible immediately");

  await editor
    .getByRole("button", { name: /^(Add note|Save changes)$/ })
    .click();

  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/notes$/);
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("a conflicting autosave offers reload and overwrite", async ({ page }) => {
  const title = `Conflict ${Date.now()}`;
  await createNote(page.request, title, "Original body");
  const editor = await openExistingNoteEditor(page, title);
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();

  const noteId = await findNoteId(page.request, title);
  const external = await page.request.patch(`/api/notes/${noteId}`, {
    data: { title, content: "External change" },
  });
  expect(external.ok(), await external.text()).toBeTruthy();

  await editor.getByLabel("Content").fill("Local change");
  await expect(
    editor.getByText(
      "This note changed in another session. Review the saved version or overwrite it.",
    ),
  ).toBeVisible();

  await editor.getByRole("button", { name: "Reload saved note" }).click();
  await expect(editor.getByLabel("Content")).toHaveValue("External change");
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
});

test("opening the panel alone does not create an empty note", async ({
  page,
}) => {
  const title = `Blank panel ${Date.now()}`;
  await page.goto("/notes");
  await waitForNotesGrid(page);

  await expect(
    page.getByRole("button", { name: "New note" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New note" }).click();

  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor).toBeVisible();
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
  await expect(editor.getByLabel("Title")).toBeFocused();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(1);

  const response = await page.request.get("/api/notes", {
    params: { q: title, limit: "50" },
  });
  const data = (await response.json()) as {
    notes: Array<{ title: string }>;
  };
  expect(data.notes.some((note) => note.title === title)).toBe(false);
});

test("a hard navigation to /notes/new opens the full-page editor", async ({
  page,
}) => {
  await page.goto("/notes/new");

  const editor = page.locator("[data-note-editor-page]");
  await expect(editor).toBeVisible();
  await expect(
    editor.getByRole("heading", { name: "New note" }),
  ).toBeVisible();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(editor.getByLabel("Title")).toHaveValue("");
  await expect(editor.getByLabel("Content")).toHaveValue("");

  const title = `Full page new ${Date.now()}`;
  await editor.getByLabel("Title").fill(title);
  await editor.getByLabel("Content").fill("Created from the full page");
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();

  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(page).toHaveURL(/\/notes$/);

  const response = await page.request.get("/api/notes", {
    params: { q: title, limit: "50" },
  });
  const data = (await response.json()) as {
    notes: Array<{ title: string; content: string }>;
  };
  expect(
    data.notes.find((note) => note.title === title)?.content,
  ).toBe("Created from the full page");
});

test("a hard navigation to /notes/[id]/edit opens the full-page editor", async ({
  page,
}) => {
  const title = `Full page edit ${Date.now()}`;
  const note = await createNote(page.request, title, "Original full page body");

  await page.goto(`/notes/${note.id}/edit`);

  const editor = page.locator("[data-note-editor-page]");
  await expect(editor).toBeVisible();
  await expect(
    editor.getByRole("heading", { name: "Edit note" }),
  ).toBeVisible();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  await expect(editor.getByLabel("Title")).toHaveValue(title);
  await expect(editor.getByLabel("Content")).toHaveValue(
    "Original full page body",
  );

  await editor.getByLabel("Content").fill("Edited from the full page");
  await expect(editor.getByText("Saved", { exact: true })).toBeVisible();

  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(page).toHaveURL(/\/notes$/);

  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${note.id}`);
      return ((await response.json()) as { content: string }).content;
    })
    .toBe("Edited from the full page");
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
    // The first autosave moves the route to /notes/[id]/edit; wait for that
    // handoff so the mode state is not reset mid-click.
    await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
    await expect(editor.getByText("Saved", { exact: true })).toBeVisible();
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

  test("the editor fits the phone width and keeps its counter above the textarea", async ({
    page,
  }) => {
    const editor = await openEditor(page);
    const counter = editor.locator("[data-note-length]");
    await expect(counter).toBeVisible();

    const metrics = await editor.evaluate((root) => {
      const count = root.querySelector("[data-note-length]");
      const textarea = root.querySelector("textarea");
      return {
        docWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        editorRight: root.getBoundingClientRect().right,
        counterBottom: count?.getBoundingClientRect().bottom ?? 0,
        textareaTop: textarea?.getBoundingClientRect().top ?? 0,
      };
    });
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.docWidth + 1);
    expect(metrics.editorRight).toBeLessThanOrEqual(metrics.docWidth + 1);
    expect(metrics.counterBottom).toBeLessThanOrEqual(metrics.textareaTop + 1);

    const toolbarButton = editor
      .getByRole("toolbar", { name: "Text formatting" })
      .getByRole("button")
      .first();
    const box = await toolbarButton.boundingBox();
    expect(box, "toolbar button should be visible").not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(32);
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
