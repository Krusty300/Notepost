import { expect, test } from "@playwright/test";

import { createNote, E2E_CRON_SECRET, uploadImage } from "./helpers";

type TrashResponse = {
  notes: Array<{ id: string; title: string; deletedAt: string | null }>;
};

type ImagesResponse = {
  images: Array<{ id: string }>;
  orphanCount: number;
  orphanBytes: number;
  orphanIds: string[];
};

type OrphanResponse = { count: number; bytes: number };

type RevisionsResponse = {
  revisions: Array<{ id: string; content: string }>;
  limit: number;
  retentionDays: number;
};

type NotesPage = {
  notes: Array<{ id: string; title: string; content: string }>;
};

test("trashed notes can be restored or deleted forever", async ({ page }) => {
  const title = `Trash recovery ${Date.now()}`;
  const note = await createNote(page.request, title, "Trash body");

  const softDelete = await page.request.delete(`/api/notes/${note.id}`);
  expect(softDelete.status(), await softDelete.text()).toBe(200);
  expect((await page.request.get(`/api/notes/${note.id}`)).status()).toBe(404);

  const trash = (await (
    await page.request.get("/api/notes/trash")
  ).json()) as TrashResponse;
  const trashed = trash.notes.find((item) => item.id === note.id);
  expect(trashed).toBeTruthy();
  expect(trashed?.deletedAt).toBeTruthy();

  await page.goto("/notes/trash");
  const row = page.locator("li").filter({ hasText: title });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Restore" }).click();
  await expect(row).toHaveCount(0);

  const restored = await (await page.request.get(`/api/notes/${note.id}`)).json();
  expect(restored).toMatchObject({ id: note.id, deletedAt: null });

  const secondDelete = await page.request.delete(`/api/notes/${note.id}`);
  expect(secondDelete.status(), await secondDelete.text()).toBe(200);
  const permanentDelete = await page.request.delete(
    `/api/notes/trash/${note.id}`,
  );
  expect(permanentDelete.status(), await permanentDelete.text()).toBe(200);

  const after = (await (
    await page.request.get("/api/notes/trash")
  ).json()) as TrashResponse;
  expect(after.notes.some((item) => item.id === note.id)).toBe(false);
});

test("revisions snapshot edits and restores are reversible", async ({
  page,
}) => {
  const title = `Revision source ${Date.now()}`;
  const note = await createNote(page.request, title, "original body");

  const patch = await page.request.patch(`/api/notes/${note.id}`, {
    data: { content: "changed body" },
  });
  expect(patch.status(), await patch.text()).toBe(200);

  const response = await page.request.get(`/api/notes/${note.id}/revisions`);
  expect(response.status(), await response.text()).toBe(200);
  const data = (await response.json()) as RevisionsResponse;
  expect(data.limit).toBe(30);
  expect(data.retentionDays).toBe(30);

  const original = data.revisions.find(
    (revision) => revision.content === "original body",
  );
  expect(original).toBeTruthy();

  const restore = await page.request.post(
    `/api/notes/${note.id}/revisions/${original!.id}/restore`,
  );
  expect(restore.status(), await restore.text()).toBe(200);

  const restored = await (await page.request.get(`/api/notes/${note.id}`)).json();
  expect(restored).toMatchObject({ id: note.id, content: "original body" });

  const after = (await (
    await page.request.get(`/api/notes/${note.id}/revisions`)
  ).json()) as RevisionsResponse;
  expect(after.revisions.length).toBeGreaterThanOrEqual(
    data.revisions.length + 1,
  );
});

test("orphan cleanup protects trashed notes and revision references", async ({
  page,
}) => {
  const protectedImage = await uploadImage(page.request);
  const trashedImage = await uploadImage(page.request);

  const revisionNote = await createNote(
    page.request,
    `Revision image ${Date.now()}`,
    `![pixel](/api/images/${protectedImage.id})`,
  );
  const patch = await page.request.patch(`/api/notes/${revisionNote.id}`, {
    data: { content: "The image was removed from this version." },
  });
  expect(patch.status(), await patch.text()).toBe(200);

  const trashedNote = await createNote(
    page.request,
    `Trashed image ${Date.now()}`,
    `![pixel](/api/images/${trashedImage.id})`,
  );
  const softDelete = await page.request.delete(`/api/notes/${trashedNote.id}`);
  expect(softDelete.status(), await softDelete.text()).toBe(200);

  // While referenced by trash/revisions, images must not be treated as orphans.
  const before = (await (
    await page.request.get("/api/images/orphans")
  ).json()) as OrphanResponse;
  expect(before.count).toBe(0);

  // A truly unused upload should be cleanable via the orphan endpoint.
  const looseImage = await uploadImage(page.request);
  const loose = (await (
    await page.request.get("/api/images/orphans")
  ).json()) as OrphanResponse;
  expect(loose.count).toBe(1);

  const cleanup = await page.request.post("/api/images/orphans");
  expect(cleanup.status(), await cleanup.text()).toBe(200);
  expect(await cleanup.json()).toMatchObject({ deleted: 1 });
  expect((await page.request.get(`/api/images/${looseImage.id}`)).status()).toBe(
    404,
  );

  // Permanently deleting the trashed note makes its image an orphan; the delete
  // endpoint cleans it up so references never linger.
  const forever = await page.request.delete(
    `/api/notes/trash/${trashedNote.id}`,
  );
  expect(forever.status(), await forever.text()).toBe(200);
  expect((await page.request.get(`/api/images/${trashedImage.id}`)).status()).toBe(
    404,
  );

  const images = (await (
    await page.request.get("/api/images")
  ).json()) as ImagesResponse;
  expect(images.orphanIds).not.toContain(protectedImage.id);
  expect(images.orphanIds).not.toContain(trashedImage.id);
  expect(
    (await page.request.get(`/api/images/${protectedImage.id}`)).status(),
  ).toBe(200);
});

test("import preview resolves conflicts with skip, update, and rename", async ({
  page,
}) => {
  const stamp = Date.now();
  const conflictTitle = `Conflict title ${stamp}`;
  const freshTitle = `Fresh import ${stamp}`;
  const existing = await createNote(page.request, conflictTitle, "Original body");

  const backup = {
    app: "notes",
    version: 2,
    notes: [
      { title: conflictTitle, content: "Imported body", tags: [], pinned: false },
      { title: freshTitle, content: "Fresh body", tags: [], pinned: false },
    ],
    images: [],
  };

  const previewResponse = await page.request.post(
    "/api/notes/import/preview",
    { data: backup },
  );
  expect(previewResponse.status(), await previewResponse.text()).toBe(200);
  const preview = await previewResponse.json();
  expect(preview.total).toBe(2);
  expect(preview.conflicts).toHaveLength(1);
  expect(preview.outcomes.skip).toMatchObject({
    createCount: 1,
    skippedCount: 1,
  });
  expect(preview.outcomes.update).toMatchObject({
    createCount: 1,
    updateCount: 1,
  });
  expect(preview.outcomes.rename).toMatchObject({
    createCount: 2,
    renamedCount: 1,
  });

  const skip = await page.request.post("/api/notes/import", {
    data: { ...backup, conflictStrategy: "skip" },
  });
  expect(skip.status(), await skip.text()).toBe(200);
  expect(await skip.json()).toMatchObject({ created: 1, skipped: 1 });
  expect(await (await page.request.get(`/api/notes/${existing.id}`)).json()).toMatchObject({
    content: "Original body",
  });

  const update = await page.request.post("/api/notes/import", {
    data: { ...backup, conflictStrategy: "update" },
  });
  expect(update.status(), await update.text()).toBe(200);
  // Fresh import was created by the skip pass, so it now conflicts too.
  expect(await update.json()).toMatchObject({ created: 0, updated: 2 });
  expect(await (await page.request.get(`/api/notes/${existing.id}`)).json()).toMatchObject({
    content: "Imported body",
  });

  const rename = await page.request.post("/api/notes/import", {
    data: { ...backup, conflictStrategy: "rename" },
  });
  expect(rename.status(), await rename.text()).toBe(200);
  // Both titles now exist in the DB, so both imported notes are renamed copies.
  expect(await rename.json()).toMatchObject({ created: 2, renamed: 2 });

  const renamedPage = (await (
    await page.request.get(
      `/api/notes?q=${encodeURIComponent(`${conflictTitle} (import 2)`)}&limit=50`,
    )
  ).json()) as NotesPage;
  expect(
    renamedPage.notes.some(
      (item) => item.title === `${conflictTitle} (import 2)`,
    ),
  ).toBe(true);

  const freshPage = (await (
    await page.request.get(
      `/api/notes?q=${encodeURIComponent(freshTitle)}&limit=50`,
    )
  ).json()) as NotesPage;
  expect(freshPage.notes.some((item) => item.title === freshTitle)).toBe(true);
});

test("saved backups include trashed notes and cron backups require the secret", async ({
  page,
}) => {
  const stamp = Date.now();
  const title = `Backup source ${stamp}`;
  const trashedTitle = `Trashed backup source ${stamp}`;
  const note = await createNote(page.request, title, "Backed up body");
  const trashed = await createNote(page.request, trashedTitle, "Trashed body");
  const softDelete = await page.request.delete(`/api/notes/${trashed.id}`);
  expect(softDelete.status(), await softDelete.text()).toBe(200);
  expect((await page.request.get(`/api/notes/${note.id}`)).status()).toBe(200);

  const manual = await page.request.post("/api/backups", {
    data: { label: "E2E manual" },
  });
  expect(manual.status(), await manual.text()).toBe(201);
  const manualBackup = (await manual.json()).backup as {
    id: string;
    source: string;
    notes: number;
  };
  expect(manualBackup.source).toBe("manual");
  expect(manualBackup.notes).toBeGreaterThan(0);

  const list = await (await page.request.get("/api/backups")).json();
  expect(list.cronConfigured).toBe(true);
  expect(list.backups.some((item: { id: string }) => item.id === manualBackup.id)).toBe(
    true,
  );

  const download = await page.request.get(`/api/backups/${manualBackup.id}`);
  expect(download.status(), await download.text()).toBe(200);
  const exported = await download.json();
  expect(
    exported.notes.some((item: { title: string }) => item.title === title),
  ).toBe(true);
  const trashedEntry = exported.notes.find(
    (item: { title: string }) => item.title === trashedTitle,
  );
  expect(trashedEntry?.deletedAt).toBeTruthy();

  const missingAuth = await page.request.get("/api/cron/backups");
  expect(missingAuth.status()).toBe(401);
  const wrongSecret = await page.request.get("/api/cron/backups", {
    headers: { Authorization: "Bearer wrong-secret" },
  });
  expect(wrongSecret.status()).toBe(401);

  const cron = await page.request.post("/api/cron/backups", {
    headers: { Authorization: `Bearer ${E2E_CRON_SECRET}` },
  });
  expect(cron.status(), await cron.text()).toBe(200);
  expect(await cron.json()).toMatchObject({ failed: 0 });

  const afterCron = await (await page.request.get("/api/backups")).json();
  expect(
    afterCron.backups.some(
      (item: { source: string }) => item.source === "scheduled",
    ),
  ).toBe(true);

  const remove = await page.request.delete(`/api/backups/${manualBackup.id}`);
  expect(remove.status(), await remove.text()).toBe(200);
  expect((await page.request.get(`/api/backups/${manualBackup.id}`)).status()).toBe(
    404,
  );
});
