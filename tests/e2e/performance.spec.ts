import { expect, test } from "@playwright/test";

import { createNote, uploadImage, waitForNotesGrid } from "./helpers";

test("note grid virtualizes large lists", async ({ page }) => {
  const stamp = Date.now();

  for (let index = 0; index < 60; index += 1) {
    await createNote(
      page.request,
      `Virtual note ${stamp} ${index}`,
      "Short body for virtualization",
    );
  }

  await page.goto("/notes");
  await waitForNotesGrid(page);

  const status = page.getByRole("status").first();
  const search = page.getByRole("textbox", { name: "Search notes" });
  await search.fill(`Virtual note ${stamp}`);
  await expect(status).toHaveText("Searching notes...");
  await expect(status).toHaveText("12 notes");
  await expect(
    page.getByRole("link", { name: `Virtual note ${stamp} 59` }),
  ).toBeVisible();

  const loadMore = page.getByRole("button", { name: "Load more notes" });
  for (let loaded = 24; loaded <= 60; loaded += 12) {
    await loadMore.click();
    await expect(status).toHaveText(`${loaded} notes`);
  }

  await expect(status).toHaveText("60 notes");
  const rendered = await page.locator('[data-slot="card"]').count();
  expect(rendered).toBeGreaterThan(0);
  expect(rendered).toBeLessThan(60);
});

test("note cover images opt into lazy loading", async ({ page }) => {
  const image = await uploadImage(page.request);
  const title = `Lazy image ${Date.now()}`;
  await createNote(
    page.request,
    title,
    `![pixel](/api/images/${image.id})`,
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  await page.getByRole("textbox", { name: "Search notes" }).fill(title);

  const cover = page.locator(`img[src*="/api/images/${image.id}"]`).first();
  await expect(cover).toBeVisible();
  await expect(cover).toHaveAttribute("loading", "lazy");
});

test("streaming export keeps the backup schema", async ({ page }) => {
  const title = `Stream export ${Date.now()}`;
  await createNote(page.request, title, "Exported through a stream");

  const response = await page.request.get("/api/notes/export");
  expect(response.status(), await response.text()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/json");

  const backup = JSON.parse(await response.text()) as {
    app?: string;
    version?: number;
    notebooks?: string[];
    notes: Array<{ title: string }>;
  };
  expect(backup.app).toBe("notes");
  expect(backup.version).toBe(3);
  expect(Array.isArray(backup.notebooks)).toBe(true);
  expect(backup.notes.some((note) => note.title === title)).toBe(true);
});

test("streaming import applies NDJSON records in batches", async ({ page }) => {
  const title = `Stream import ${Date.now()}`;
  const body = [
    JSON.stringify({
      type: "meta",
      mode: "merge",
      conflictStrategy: "skip",
      noteCount: 1,
      imageCount: 0,
    }),
    JSON.stringify({
      type: "note",
      note: { title, content: "Imported by stream", tags: [], pinned: false },
    }),
    JSON.stringify({ type: "end" }),
  ].join("\n");

  const response = await page.request.post("/api/notes/import/stream", {
    data: body,
    headers: { "Content-Type": "application/x-ndjson" },
  });
  expect(response.status(), await response.text()).toBe(200);
  expect(await response.json()).toMatchObject({ created: 1, imported: 1 });

  const search = await page.request.get(
    `/api/notes?q=${encodeURIComponent(title)}`,
  );
  const result = (await search.json()) as {
    notes: Array<{ title: string }>;
  };
  expect(result.notes.some((note) => note.title === title)).toBe(true);
});

test("streaming import rejects a truncated stream", async ({ page }) => {
  const response = await page.request.post("/api/notes/import/stream", {
    data: JSON.stringify({
      type: "meta",
      mode: "merge",
      conflictStrategy: "skip",
      noteCount: 1,
      imageCount: 0,
    }),
    headers: { "Content-Type": "application/x-ndjson" },
  });

  expect(response.status(), await response.text()).toBe(400);
});
