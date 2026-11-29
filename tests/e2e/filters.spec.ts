import { expect, test } from "@playwright/test";

import { createNote, openFilterMenu } from "./helpers";

type NotesPage = {
  notes: Array<{ id: string; title: string; tags: string[]; pinned: boolean }>;
  nextCursor: string | null;
  tags: string[];
};

test("tag chips require every selected tag", async ({ page }) => {
  const stamp = String(Date.now());
  const alpha = `alpha-${stamp}`;
  const beta = `beta-${stamp}`;

  await createNote(page.request, `Filter both ${stamp}`, "Both", [alpha, beta]);
  await createNote(page.request, `Filter alpha ${stamp}`, "Alpha only", [alpha]);
  await createNote(page.request, `Filter beta ${stamp}`, "Beta only", [beta]);

  const response = await page.request.get("/api/notes", {
    params: { q: stamp, tags: `${alpha},${beta}` },
  });
  expect(response.ok(), await response.text()).toBeTruthy();

  const pageData = (await response.json()) as NotesPage;
  expect(pageData.notes.map((note) => note.title)).toEqual([
    `Filter both ${stamp}`,
  ]);
  expect(pageData.notes[0].tags).toEqual(expect.arrayContaining([alpha, beta]));

  await page.goto("/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  const menu = await openFilterMenu(page);
  await menu.getByRole("button", { name: `Filter by tag ${alpha}` }).click();
  await menu.getByRole("button", { name: `Filter by tag ${beta}` }).click();

  const both = page
    .locator('[data-slot="card"]')
    .filter({ hasText: `Filter both ${stamp}` });
  const alphaOnly = page
    .locator('[data-slot="card"]')
    .filter({ hasText: `Filter alpha ${stamp}` });

  await expect(both).toBeVisible();
  await expect(alphaOnly).toHaveCount(0);
});

test("pinned-only combines with search and tag filters", async ({ page }) => {
  const stamp = String(Date.now());
  const tag = `pinned-${stamp}`;

  await createNote(page.request, `Pinned target ${stamp}`, "Pinned", [tag]);
  const pinned = await createNote(
    page.request,
    `Pinned match ${stamp}`,
    "Pinned and tagged",
    [tag],
  );
  await page.request.patch(`/api/notes/${pinned.id}`, { data: { pinned: true } });

  const response = await page.request.get("/api/notes", {
    params: { q: stamp, tags: tag, pinned: "true" },
  });
  expect(response.ok(), await response.text()).toBeTruthy();

  const pageData = (await response.json()) as NotesPage;
  expect(pageData.notes.map((note) => note.title)).toEqual([
    `Pinned match ${stamp}`,
  ]);
  expect(pageData.notes[0].pinned).toBe(true);

  await page.goto("/notes");
  await page.getByRole("textbox", { name: "Search notes" }).fill(stamp);
  const menu = await openFilterMenu(page);
  await menu.getByRole("button", { name: "Pinned only" }).click();
  await menu.getByRole("button", { name: `Filter by tag ${tag}` }).click();

  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: `Pinned match ${stamp}` }),
  ).toBeVisible();
  await expect(
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: `Pinned target ${stamp}` }),
  ).toHaveCount(0);
});

test("keyset pagination stays scoped to active filters", async ({ page }) => {
  const stamp = String(Date.now());
  const tag = `page-${stamp}`;

  for (let index = 0; index < 13; index += 1) {
    await createNote(page.request, `Page ${stamp} ${index}`, "Body", [tag]);
  }

  const firstResponse = await page.request.get("/api/notes", {
    params: { q: stamp, tags: `#${tag}`, limit: "12" },
  });
  expect(firstResponse.ok(), await firstResponse.text()).toBeTruthy();

  const first = (await firstResponse.json()) as NotesPage;
  expect(first.notes).toHaveLength(12);
  expect(first.nextCursor).toBeTruthy();

  const secondResponse = await page.request.get("/api/notes", {
    params: {
      q: stamp,
      tags: `#${tag}`,
      limit: "12",
      cursor: first.nextCursor!,
    },
  });
  expect(secondResponse.ok(), await secondResponse.text()).toBeTruthy();

  const second = (await secondResponse.json()) as NotesPage;
  expect(second.notes).toHaveLength(1);
  expect(second.nextCursor).toBeNull();

  const ids = new Set([...first.notes, ...second.notes].map((note) => note.id));
  expect(ids.size).toBe(13);

  const mismatch = await page.request.get("/api/notes", {
    params: {
      q: `${stamp}-changed`,
      tags: `#${tag}`,
      limit: "12",
      cursor: first.nextCursor!,
    },
  });
  expect(mismatch.status()).toBe(400);
  expect(((await mismatch.json()) as { error: string }).error).toBe(
    "Invalid cursor",
  );
});
