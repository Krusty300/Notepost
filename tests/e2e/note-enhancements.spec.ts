import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import {
  createNote,
  openNoteActions,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

test("markdown preview adds safe code blocks, callouts, and collapsibles", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Markdown enhancements ${stamp}`,
    [
      "```ts",
      `const longLine = "${"x".repeat(110)}";`,
      "```",
      "",
      "> [!WARNING] Watch out",
      "> This is a warning body.",
      "",
      "> [!DETAILS][+] More details",
      "> Hidden details body.",
      "",
      '<img src=x onerror="window.__unsafeNoteHtml = true">',
    ].join("\n"),
  );

  await page.goto(`/notes/${note.id}`);
  const article = page.locator("[data-note-detail-article]");

  const codeBlock = article.locator(".note-code-block").first();
  await expect(codeBlock).toContainText(/ts/i);
  await expect(codeBlock.getByRole("button", { name: "Copy code" })).toBeVisible();
  await expect(codeBlock.locator("pre")).toHaveAttribute(
    "data-scroll-slider-orientation",
    "horizontal",
  );

  const callout = article.locator('[data-note-callout="warning"]');
  await expect(callout).toContainText("Watch out");
  await expect(callout).toContainText("This is a warning body.");

  const details = article.locator(".note-collapsible");
  await details.getByText("More details").click();
  await expect(details).toContainText("Hidden details body.");

  const unsafeRan = await page.evaluate(
    () => (window as Window & { __unsafeNoteHtml?: boolean }).__unsafeNoteHtml === true,
  );
  expect(unsafeRan).toBe(false);
});

test("full note detail keeps the theme toggle visible in reading mode", async ({
  page,
}) => {
  const note = await createNote(page.request, "Theme detail", "Body");
  await page.goto(`/notes/${note.id}`);

  const root = page.locator("html");
  const before = await root.getAttribute("class");
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await expect
    .poll(async () => root.getAttribute("class"))
    .not.toBe(before ?? "");

  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: "Focus mode" }).click();
  await expect(page.locator("[data-note-exit-focus]")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Toggle theme" }),
  ).toBeVisible();
});

test("note exports include text, Markdown, ZIP, HTML, and print actions", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const title = `Export enhancements ${stamp}`;
  const note = await createNote(
    page.request,
    title,
    `![cover](/api/images/${image.id})`,
  );

  await page.goto(`/notes/${note.id}`);

  let menu = await openNoteActions(page);
  await expect(
    menu.getByRole("button", { name: "Copy as text" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "Copy as Markdown" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "Markdown (.md)" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "Markdown + images (.zip)" }),
  ).toBeVisible();
  await expect(
    menu.getByRole("button", { name: "HTML (.html)" }),
  ).toBeVisible();
  await expect(menu.getByRole("button", { name: "Print note" })).toBeVisible();

  const [zip] = await Promise.all([
    page.waitForEvent("download"),
    menu.getByRole("button", { name: "Markdown + images (.zip)" }).click(),
  ]);
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const zipPath = await zip.path();
  const zipBytes = zipPath ? await readFile(zipPath) : Buffer.alloc(0);
  expect(zipBytes.subarray(0, 2).toString()).toBe("PK");

  menu = await openNoteActions(page);
  const [html] = await Promise.all([
    page.waitForEvent("download"),
    menu.getByRole("button", { name: "HTML (.html)" }).click(),
  ]);
  expect(html.suggestedFilename()).toMatch(/\.html$/);
  const htmlPath = await html.path();
  const htmlText = htmlPath ? await readFile(htmlPath, "utf8") : "";
  expect(htmlText).toContain("<title>Export enhancements");
  expect(htmlText).toContain("data:image/png;base64,");
});

test("version history compares revisions and confirms reversible restores", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `History enhancements ${stamp}`;
  const note = await createNote(page.request, title, "original body");

  const firstPatch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "middle body" },
  });
  expect(firstPatch.ok()).toBeTruthy();
  const secondPatch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "changed body" },
  });
  expect(secondPatch.ok()).toBeTruthy();

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await page.getByRole("link", { name: title, exact: true }).click();
  const panel = page.locator("[data-note-detail-panel]");
  await expect(panel).toBeVisible();

  const menu = await openNoteActions(page);
  await menu
    .getByRole("button", { name: `Version history for ${title}` })
    .click();

  const dialog = page.locator("[data-note-history-dialog]");
  await expect(dialog).toBeVisible();
  await expect
    .poll(async () => dialog.locator("ol > li").count())
    .toBeGreaterThanOrEqual(2);

  const older = dialog.locator("ol > li").nth(1);
  await expect(older.locator("[data-note-change-summary]")).toContainText(
    "Content changed",
  );

  await older.getByRole("button", { name: /^Compare version from/ }).click();
  const compare = dialog.locator("[data-note-history-compare]");
  await expect(compare).toBeVisible();
  await expect(
    compare.locator('[data-note-diff-line="removed"]').first(),
  ).toContainText("original body");
  await expect(
    compare.locator('[data-note-diff-line="added"]').first(),
  ).toContainText("changed body");

  await compare.getByRole("button", { name: "Back to list" }).click();
  await older.getByRole("button", { name: /^Restore version from/ }).click();

  const confirm = dialog.locator("[data-note-history-confirm]");
  await expect(confirm).toContainText("Restore this version?");
  await expect(confirm).toContainText("original body");
  await expect(
    confirm.getByRole("button", { name: "Open as draft" }),
  ).toBeVisible();
  await confirm.getByRole("button", { name: "Restore now" }).click();

  await expect(dialog.locator("[data-note-history-restored]")).toBeVisible();
  await expect(panel.locator("[data-note-detail-article]")).toContainText(
    "original body",
  );

  await dialog.getByRole("button", { name: "Undo" }).click();
  await expect(panel.locator("[data-note-detail-article]")).toContainText(
    "changed body",
  );
});

test("opening an older revision as a draft hands it to the live editor", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const title = `History draft ${stamp}`;
  const note = await createNote(page.request, title, "original body");
  const firstPatch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "middle body" },
  });
  expect(firstPatch.ok(), await firstPatch.text()).toBeTruthy();
  const patch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "changed body" },
  });
  expect(patch.ok(), await patch.text()).toBeTruthy();
  await expect
    .poll(async () => {
      const response = await page.request.get(`/api/notes/${note.id}/revisions`);
      if (!response.ok()) return 0;
      const data = (await response.json()) as { revisions?: unknown[] };
      return data.revisions?.length ?? 0;
    })
    .toBeGreaterThanOrEqual(2);

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);
  await page.getByRole("link", { name: title, exact: true }).click();

  const menu = await openNoteActions(page);
  await menu
    .getByRole("button", { name: `Version history for ${title}` })
    .click();
  const dialog = page.locator("[data-note-history-dialog]");
  await expect
    .poll(async () => dialog.locator("ol > li").count(), { timeout: 15_000 })
    .toBeGreaterThanOrEqual(2);

  await dialog.locator("ol > li").nth(1).getByRole("button", { name: /^Restore version from/ }).click();
  await dialog
    .locator("[data-note-history-confirm]")
    .getByRole("button", { name: "Open as draft" })
    .click();

  await expect(page).toHaveURL(new RegExp(`/notes/${note.id}/edit$`));
  const editor = page.getByRole("dialog", { name: "Note editor" });
  await expect(editor.getByLabel("Content")).toHaveValue("original body");
  await expect(editor.locator("[data-recovered-draft]")).toBeVisible();

  const saved = await page.request.get(`/api/notes/${note.id}`);
  const data = (await saved.json()) as { content: string };
  expect(data.content).toBe("changed body");
});
