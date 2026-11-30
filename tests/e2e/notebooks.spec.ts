import {
  expect,
  test,
  type Browser,
  type BrowserContext,
} from "@playwright/test";

import {
  chooseComboboxOption,
  createNote,
  createNotebook,
  openFilterMenu,
  openNotesMenu,
  waitForNotesGrid,
  type CreatedNote,
  type Notebook,
} from "./helpers";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";

type NotesPage = {
  notes: CreatedNote[];
  nextCursor: string | null;
  tags: string[];
  notebooks: Notebook[];
};

type NotebookList = { notebooks: Notebook[] };

type BackupNote = {
  title: string;
  notebook?: string | null;
};

type NotesBackup = {
  version?: number;
  notebooks?: string[];
  notes: BackupNote[];
};

async function signUpSecondUser(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const response = await context.request.post("/api/auth/sign-up/email", {
    data: {
      name: "Notebook Reader",
      email: `notebooks-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      password: "Playwright!2026",
    },
    headers: { Origin: BASE_URL },
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  return context;
}

async function findNotebook(
  request: BrowserContext["request"],
  name: string,
): Promise<Notebook> {
  const response = await request.get("/api/notebooks");
  expect(response.ok(), await response.text()).toBeTruthy();

  const { notebooks } = (await response.json()) as NotebookList;
  const notebook = notebooks.find((item) => item.name === name);
  expect(notebook, `Notebook ${name} was not found`).toBeTruthy();
  return notebook!;
}

async function findNoteByTitle(
  request: BrowserContext["request"],
  title: string,
): Promise<CreatedNote> {
  const response = await request.get("/api/notes", {
    params: { q: title, limit: "50" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();

  const { notes } = (await response.json()) as NotesPage;
  const note = notes.find((item) => item.title === title);
  expect(note, `Note ${title} was not found`).toBeTruthy();
  return note!;
}

test("notebook CRUD normalizes names and deleting one keeps its notes", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const name = `Work ${stamp}`;

  const created = await createNotebook(page.request, `  Work   ${stamp}  `);
  expect(created.name).toBe(name);
  expect(created.noteCount).toBe(0);

  const duplicate = await page.request.post("/api/notebooks", {
    data: { name: name.toLocaleLowerCase() },
  });
  expect(duplicate.status()).toBe(409);

  const other = await createNotebook(page.request, `Reading ${stamp}`);
  const assigned = await createNote(
    page.request,
    `Notebook CRUD assigned ${stamp}`,
    "Body",
    [],
    created.id,
  );
  const unorganized = await createNote(
    page.request,
    `Notebook CRUD loose ${stamp}`,
  );
  expect(assigned.notebookId).toBe(created.id);
  expect(unorganized.notebookId).toBeNull();

  const filtered = await page.request.get("/api/notes", {
    params: { q: stamp, notebook: created.id },
  });
  expect(filtered.ok(), await filtered.text()).toBeTruthy();
  const filteredPage = (await filtered.json()) as NotesPage;
  expect(filteredPage.notes.map((note) => note.id)).toEqual([assigned.id]);
  expect(filteredPage.notebooks.find((item) => item.id === created.id)?.noteCount).toBe(1);

  const loose = await page.request.get("/api/notes", {
    params: { q: stamp, notebook: "unorganized" },
  });
  const loosePage = (await loose.json()) as NotesPage;
  expect(loosePage.notes.map((note) => note.id)).toEqual([unorganized.id]);

  const rename = `Work renamed ${stamp}`;
  const renamed = await page.request.patch(`/api/notebooks/${created.id}`, {
    data: { name: `  ${rename}  ` },
  });
  expect(renamed.ok(), await renamed.text()).toBeTruthy();
  expect(((await renamed.json()) as { notebook: Notebook }).notebook.name).toBe(
    rename,
  );

  const renameConflict = await page.request.patch(`/api/notebooks/${other.id}`, {
    data: { name: rename.toLocaleUpperCase() },
  });
  expect(renameConflict.status()).toBe(409);

  const deletion = await page.request.delete(`/api/notebooks/${created.id}`);
  expect(deletion.ok(), await deletion.text()).toBeTruthy();

  const afterDeletion = await (await page.request.get(`/api/notes/${assigned.id}`)).json();
  expect(afterDeletion.notebookId).toBeNull();
  expect(afterDeletion.title).toBe(assigned.title);

  const notebooks = (await (await page.request.get("/api/notebooks")).json()) as NotebookList;
  expect(notebooks.notebooks.some((item) => item.id === created.id)).toBe(false);
});

test("notebook pagination cursors are scoped to the selected notebook", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const notebook = await createNotebook(page.request, `Paged ${stamp}`);

  for (let index = 0; index < 13; index += 1) {
    await createNote(
      page.request,
      `Paged note ${stamp} ${index}`,
      "Body",
      [],
      notebook.id,
    );
  }
  await createNote(page.request, `Paged loose ${stamp}`);

  const firstResponse = await page.request.get("/api/notes", {
    params: {
      q: stamp,
      notebook: notebook.id,
      limit: "12",
    },
  });
  expect(firstResponse.ok(), await firstResponse.text()).toBeTruthy();

  const first = (await firstResponse.json()) as NotesPage;
  expect(first.notes).toHaveLength(12);
  expect(first.nextCursor).toBeTruthy();
  expect(
    first.notes.every(
      (note) => note.title.startsWith("Paged note") && note.notebookId === notebook.id,
    ),
  ).toBe(true);

  const secondResponse = await page.request.get("/api/notes", {
    params: {
      q: stamp,
      notebook: notebook.id,
      limit: "12",
      cursor: first.nextCursor!,
    },
  });
  const second = (await secondResponse.json()) as NotesPage;
  expect(second.notes).toHaveLength(1);
  expect(second.nextCursor).toBeNull();

  const ids = new Set([...first.notes, ...second.notes].map((note) => note.id));
  expect(ids.size).toBe(13);

  const mismatch = await page.request.get("/api/notes", {
    params: {
      q: stamp,
      notebook: "unorganized",
      limit: "12",
      cursor: first.nextCursor!,
    },
  });
  expect(mismatch.status()).toBe(400);
  expect(((await mismatch.json()) as { error: string }).error).toBe(
    "Invalid cursor",
  );
});

test("notebooks are private to their account", async ({ page, browser }) => {
  const stamp = String(Date.now());
  const notebook = await createNotebook(page.request, `Private ${stamp}`);
  const note = await createNote(
    page.request,
    `Private note ${stamp}`,
    "Body",
    [],
    notebook.id,
  );

  const secondUser = await signUpSecondUser(browser);

  try {
    const theirNotebooks = (await (
      await secondUser.request.get("/api/notebooks")
    ).json()) as NotebookList;
    expect(
      theirNotebooks.notebooks.some((item) => item.id === notebook.id),
    ).toBe(false);

    const patch = await secondUser.request.patch(`/api/notebooks/${notebook.id}`, {
      data: { name: `Stolen ${stamp}` },
    });
    expect(patch.status()).toBe(404);
    expect(
      (await secondUser.request.delete(`/api/notebooks/${notebook.id}`)).status(),
    ).toBe(404);

    const assignment = await secondUser.request.post("/api/notes", {
      data: {
        title: `Foreign assignment ${stamp}`,
        content: "Body",
        tags: [],
        notebookId: notebook.id,
      },
    });
    expect(assignment.status()).toBe(400);
    expect(((await assignment.json()) as { error: string }).error).toBe(
      "Notebook not found",
    );

    const filtered = await secondUser.request.get("/api/notes", {
      params: { notebook: notebook.id },
    });
    const filteredPage = (await filtered.json()) as NotesPage;
    expect(filteredPage.notes).toEqual([]);
    expect(
      filteredPage.notebooks.some((item) => item.id === notebook.id),
    ).toBe(false);

    const original = (await (
      await page.request.get(`/api/notes/${note.id}`)
    ).json()) as CreatedNote;
    expect(original.notebookId).toBe(notebook.id);
  } finally {
    await secondUser.close();
  }
});

test("JSON export and import restore notebooks by portable name", async ({
  page,
  browser,
}) => {
  const stamp = String(Date.now());
  const name = `Travel ${stamp}`;
  const notebook = await createNotebook(page.request, name);
  const title = `Travel note ${stamp}`;
  await createNote(page.request, title, "Body", [], notebook.id);

  const exportResponse = await page.request.get("/api/notes/export");
  expect(exportResponse.status(), await exportResponse.text()).toBe(200);
  const backup = (await exportResponse.json()) as NotesBackup;
  expect(backup.version).toBe(3);
  expect(backup.notebooks).toContain(name);

  const exportedNote = backup.notes.find((note) => note.title === title);
  expect(exportedNote?.notebook).toBe(name);

  const secondUser = await signUpSecondUser(browser);

  try {
    const importResponse = await secondUser.request.post("/api/notes/import", {
      data: {
        mode: "merge",
        conflictStrategy: "skip",
        notebooks: [name],
        notes: [exportedNote!],
      },
    });
    expect(importResponse.ok(), await importResponse.text()).toBeTruthy();

    const imported = (await importResponse.json()) as NotebookList & {
      created: number;
    };
    expect(imported.created).toBe(1);

    const restored = await findNotebook(secondUser.request, name);
    expect(restored.id).not.toBe(notebook.id);
    expect(restored.noteCount).toBe(1);

    const restoredNote = await findNoteByTitle(secondUser.request, title);
    expect(restoredNote.notebookId).toBe(restored.id);
  } finally {
    await secondUser.close();
  }
});

test("streaming import recreates a notebook named only in a note", async ({
  browser,
}) => {
  const secondUser = await signUpSecondUser(browser);
  const stamp = String(Date.now());
  const name = `Stream notebook ${stamp}`;
  const title = `Stream notebook note ${stamp}`;

  try {
    const body = [
      JSON.stringify({
        type: "meta",
        mode: "merge",
        conflictStrategy: "skip",
        noteCount: 1,
        imageCount: 0,
        notebooks: [],
      }),
      JSON.stringify({
        type: "note",
        note: {
          title,
          content: "Restored by stream",
          tags: [],
          pinned: false,
          notebook: name,
        },
      }),
      JSON.stringify({ type: "end" }),
    ].join("\n");

    const response = await secondUser.request.post("/api/notes/import/stream", {
      data: body,
      headers: { "Content-Type": "application/x-ndjson" },
    });
    expect(response.status(), await response.text()).toBe(200);
    expect(await response.json()).toMatchObject({ created: 1, imported: 1 });

    const notebook = await findNotebook(secondUser.request, name);
    const note = await findNoteByTitle(secondUser.request, title);
    expect(note.notebookId).toBe(notebook.id);
  } finally {
    await secondUser.close();
  }
});

test("notebooks drawer supports keyboard create, rename, and delete", async ({
  page,
}) => {
  const stamp = String(Date.now());
  await page.goto("/notes");
  await expect(page.getByRole("heading", { name: "My Notes" })).toBeVisible();

  const menu = await openNotesMenu(page);
  const trigger = menu.getByRole("button", { name: "Manage notebooks" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/notes\?organize=notebooks$/);
  await expect(
    page.getByRole("heading", { name: "Manage notebooks" }),
  ).toBeVisible();

  const createTrigger = page.getByRole("button", { name: "New notebook" });
  await createTrigger.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog", { name: "New notebook" });
  await expect(dialog).toBeVisible();
  const nameInput = dialog.getByLabel("Notebook name");
  await expect(nameInput).toBeFocused();

  const name = `Keyboard ${stamp}`;
  await nameInput.fill(name);
  await nameInput.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.locator("[data-notebook-row]").filter({ hasText: name }),
  ).toBeVisible();

  const created = await findNotebook(page.request, name);
  const assigned = await createNote(
    page.request,
    `Keyboard note ${stamp}`,
    "Body",
    [],
    created.id,
  );

  await page.getByRole("button", { name: `Rename notebook ${name}` }).click();
  const renameDialog = page.getByRole("dialog", { name: "Rename notebook" });
  await expect(renameDialog).toBeVisible();
  await expect(renameDialog.getByLabel("Notebook name")).toHaveValue(name);

  const renamed = `Keyboard renamed ${stamp}`;
  await renameDialog.getByLabel("Notebook name").fill(renamed);
  await renameDialog.getByRole("button", { name: "Rename" }).click();
  await expect(renameDialog).toHaveCount(0);
  await expect(
    page.locator("[data-notebook-row]").filter({ hasText: renamed }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: `Delete notebook ${renamed}` })
    .click();
  const confirm = page.getByRole("alertdialog", { name: "Delete notebook" });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
  await confirm.getByRole("button", { name: "Delete notebook" }).click();
  await expect(
    page.locator("[data-notebook-row]").filter({ hasText: renamed }),
  ).toHaveCount(0);

  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${assigned.id}`);
      return ((await response.json()) as CreatedNote).notebookId;
    })
    .toBeNull();

  await createTrigger.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(createTrigger).toBeFocused();
});

test("notebook filters, editor assignment, and bulk moves work from the UI", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const name = `UI Work ${stamp}`;
  const notebook = await createNotebook(page.request, name);
  const inNotebook = await createNote(
    page.request,
    `UI assigned ${stamp}`,
    "Body",
    [],
    notebook.id,
  );
  const loose = await createNote(page.request, `UI loose ${stamp}`);

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const filterMenu = await openFilterMenu(page);
  const chip = filterMenu.getByRole("button", {
    name: `Filter by notebook ${name}`,
  });
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").first()).toHaveText("1 note");
  const assignedCard = page
    .locator('[data-slot="card"]')
    .filter({ hasText: inNotebook.title });
  await expect(assignedCard).toBeVisible();
  await expect(assignedCard).toContainText(name);

  const unorganized = filterMenu.getByRole("button", {
    name: "Filter by Unorganized",
  });
  await unorganized.click();
  await expect(unorganized).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator('[data-slot="card"]').filter({ hasText: loose.title }),
  ).toBeVisible();

  await filterMenu.getByRole("button", { name: "All notebooks" }).click();
  await page.keyboard.press("Escape");
  await openNotesMenu(page);
  await page.getByRole("button", { name: "Open command palette" }).click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette
    .getByRole("combobox", { name: "Search commands and notes" })
    .fill(`Filter by ${name}`);
  await palette.getByRole("option", { name: `Filter by ${name}` }).click();
  const reopenedFilterMenu = await openFilterMenu(page);
  await expect(
    reopenedFilterMenu.getByRole("button", {
      name: `Filter by notebook ${name}`,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New note" }).click();
  const editorTitle = page.getByRole("textbox", { name: "Title" });
  await editorTitle.fill(`Draft notebook ${stamp}`);
  await chooseComboboxOption(
    page,
    page.getByRole("combobox", { name: "Notebook", exact: true }),
    notebook.name,
  );
  await page
    .getByRole("button", { name: /^(Add note|Save changes)$/ })
    .click();
  let editorNote: CreatedNote | undefined;
  await expect
    .poll(async () => {
      const response = await page.request.get("/api/notes", {
        params: { q: `Draft notebook ${stamp}`, limit: "50" },
      });
      const data = (await response.json()) as NotesPage;
      editorNote = data.notes.find(
        (note) => note.title === `Draft notebook ${stamp}`,
      );
      return Boolean(editorNote);
    })
    .toBe(true);
  expect(editorNote?.notebookId).toBe(notebook.id);
  // Explicit Save closes the live panel; no separate close click is needed.
  await expect(page.getByRole("dialog", { name: "Note editor" })).toHaveCount(0);

  const finalFilterMenu = await openFilterMenu(page);
  await finalFilterMenu.getByRole("button", { name: "All notebooks" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  await expect(page.getByRole("status").first()).toHaveText("3 notes");
  await page.getByRole("checkbox", { name: `Select ${loose.title}` }).check();
  const bulkActions = page.getByRole("group", { name: "Bulk actions" });
  await chooseComboboxOption(
    page,
    bulkActions.getByRole("combobox", {
      name: "Notebook for selected notes",
    }),
    notebook.name,
  );
  await bulkActions.getByRole("button", { name: "Move", exact: true }).click();

  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${loose.id}`);
      return ((await response.json()) as CreatedNote).notebookId;
    })
    .toBe(notebook.id);
});
