import { expect, test, type Page } from "@playwright/test";

import {
  createNote,
  createNotebook,
  openNoteActions,
  uploadImage,
  waitForNotesGrid,
} from "./helpers";

async function openFullPage(page: Page, id: string) {
  await page.goto(`/notes/${id}`);
  await expect(
    page.locator('[data-note-detail-view="page"][data-note-ready]'),
  ).toBeVisible();
}

test("focus mode hides article chrome, persists per note, and can be exited", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Focus mode ${stamp}`,
    Array.from({ length: 20 }, (_, index) => `Paragraph ${index + 1}`).join(
      "\n\n",
    ),
  );

  await openFullPage(page, note.id);
  await expect(page.getByRole("link", { name: "Back to notes" })).toBeVisible();

  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: /^Focus mode\b/ }).click();

  const reader = page.locator(
    '[data-note-detail-view="page"][data-note-focus-mode]',
  );
  await expect(reader).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to notes" })).toHaveCount(0);
  await expect(page.locator("[data-note-date]")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Exit focus mode" }),
  ).toBeVisible();

  await page.reload();
  await expect(reader).toBeVisible();

  await page.getByRole("button", { name: "Exit focus mode" }).click();
  await expect(reader).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Back to notes" })).toBeVisible();
});

test("reading progress follows document scroll and scroll memory survives returning to notes", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const note = await createNote(
    page.request,
    `Scroll memory ${stamp}`,
    Array.from(
      { length: 120 },
      (_, index) => `Long note paragraph ${index + 1} with enough text to scroll.`,
    ).join("\n\n"),
  );

  await page.goto("/notes");
  await waitForNotesGrid(page);
  const search = page.getByRole("textbox", { name: "Search notes" });
  await search.fill(note.title);

  await openFullPage(page, note.id);
  const bar = page.locator("[data-note-reading-progress] > div");
  await expect
    .poll(async () =>
      Number.parseFloat(
        (await bar.evaluate((element) => element.style.width)) || "0",
      ),
    )
    .toBeLessThan(10);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect
    .poll(async () =>
      Number.parseFloat(
        (await bar.evaluate((element) => element.style.width)) || "0",
      ),
    )
    .toBeGreaterThan(95);

  await page.locator("[data-note-back-to-list]").click();
  await waitForNotesGrid(page);
  await expect(page.getByRole("textbox", { name: "Search notes" })).toHaveValue(
    note.title,
  );

  await openFullPage(page, note.id);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
});

test("previous and next notes page within the notebook with J and K", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const notebook = await createNotebook(
    page.request,
    `Pager notebook ${stamp}`,
  );
  const older = await createNote(
    page.request,
    `Pager older ${stamp}`,
    "Older body",
    [],
    notebook.id,
  );
  await page.waitForTimeout(30);
  const middle = await createNote(
    page.request,
    `Pager middle ${stamp}`,
    "Middle body",
    [],
    notebook.id,
  );
  await page.waitForTimeout(30);
  const newer = await createNote(
    page.request,
    `Pager newer ${stamp}`,
    "Newer body",
    [],
    notebook.id,
  );

  await openFullPage(page, middle.id);
  await expect(page.locator("[data-note-pager-previous]")).toHaveCount(1);
  await expect(page.locator("[data-note-pager-previous]")).toHaveAttribute(
    "href",
    `/notes/${newer.id}`,
  );
  await expect(page.locator("[data-note-pager-next]")).toHaveAttribute(
    "href",
    `/notes/${older.id}`,
  );
  await expect(page.locator("[data-note-back-to-list]")).toHaveAttribute(
    "href",
    "/notes",
  );
  await expect(page.getByText("Previous and next notes in this notebook")).toBeVisible();

  await page.keyboard.press("k");
  await expect(page).toHaveURL(`/notes/${newer.id}`);
  await expect(
    page.locator('[data-note-detail-view="page"][data-note-ready]'),
  ).toBeVisible();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(`/notes/${middle.id}`);
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
});

test("wiki links stay internal and backlinks link to the referring note", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const targetTitle = `Wiki target ${stamp}`;
  const target = await createNote(page.request, targetTitle, "Target body");
  const missingTitle = `Missing wiki target ${stamp}`;
  const source = await createNote(
    page.request,
    `Wiki source ${stamp}`,
    `See [[${targetTitle}]] and [[${missingTitle}]].`,
    ["wiki-links"],
  );
  await createNote(page.request, `Wiki related ${stamp}`, "Related body", [
    "wiki-links",
  ]);

  await openFullPage(page, source.id);
  const wikiLink = page.locator("a.note-wiki-link").filter({ hasText: targetTitle });
  await expect(wikiLink).toBeVisible();
  await expect(wikiLink).toHaveAttribute("href", `/notes/${target.id}`);
  await expect(wikiLink).not.toHaveAttribute("target", "_blank");
  await expect(page.getByText(`[[${missingTitle}]]`, { exact: false })).toBeVisible();
  await expect(
    page.locator('[data-note-reference-section="related"]'),
  ).toBeVisible();

  await wikiLink.click();
  await expect(page).toHaveURL(`/notes/${target.id}`);
  await expect(
    page.locator('[data-note-detail-view="page"][data-note-ready]'),
  ).toBeVisible();
  await expect(page.locator("[data-note-detail-panel]")).toHaveCount(0);
  const backlinks = page.locator('[data-note-reference-section="backlinks"]');
  await expect(backlinks).toBeVisible();
  await expect(
    backlinks.locator(`[data-note-reference-link="backlinks"][href="/notes/${source.id}"]`),
  ).toBeVisible();
});

test("related notes and backlinks fit a phone and show thumbnails for notes with images", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const tag = `related-images-${stamp}`;
  const targetTitle = `Responsive target ${stamp}`;
  const target = await createNote(page.request, targetTitle, "Target body", [
    tag,
  ]);
  const related = await createNote(
    page.request,
    `Related image note with an intentionally long title ${stamp}`,
    `![pixel](/api/images/${image.id})`,
    [tag],
  );
  const source = await createNote(
    page.request,
    `Backlink source ${stamp}`,
    `See [[${targetTitle}]].\n\n![pixel](/api/images/${image.id})`,
  );

  await page.setViewportSize({ width: 375, height: 812 });
  await openFullPage(page, target.id);

  const relatedSection = page.locator('[data-note-reference-section="related"]');
  const backlinksSection = page.locator(
    '[data-note-reference-section="backlinks"]',
  );
  await expect(relatedSection).toBeVisible();
  await expect(backlinksSection).toBeVisible();

  const relatedRow = relatedSection.locator(
    `[data-note-reference-link="related"][href="/notes/${related.id}"]`,
  );
  const backlinkRow = backlinksSection.locator(
    `[data-note-reference-link="backlinks"][href="/notes/${source.id}"]`,
  );
  await expect(relatedRow).toBeVisible();
  await expect(backlinkRow).toBeVisible();
  await expect(
    relatedRow.locator("[data-note-image-thumb] img"),
  ).toHaveAttribute("src", /\/api\/images\//);
  await expect(
    backlinkRow.locator("[data-note-image-thumb] img"),
  ).toHaveAttribute("src", /\/api\/images\//);

  const layout = await page.evaluate(() => {
    const rows = Array.from(
      document.querySelectorAll("[data-note-reference-link]"),
    );
    return {
      viewportWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth,
      rows: rows.map((row) => {
        const rect = row.getBoundingClientRect();
        return { left: rect.left, right: rect.right, height: rect.height };
      }),
    };
  });

  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewportWidth + 1);
  expect(layout.rows.length).toBeGreaterThanOrEqual(2);
  for (const row of layout.rows) {
    expect(row.left).toBeGreaterThanOrEqual(0);
    expect(row.right).toBeLessThanOrEqual(layout.viewportWidth + 1);
    expect(row.height).toBeGreaterThanOrEqual(44);
  }
});

test("note images move out of the article into a responsive side rail", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    `Media rail ${stamp}`,
    [
      "Intro text that stays in the article.",
      `![pixel](/api/images/${image.id})`,
      "Outro text that also stays in the article.",
    ].join("\n\n"),
  );

  await openFullPage(page, note.id);

  const article = page.locator("[data-note-detail-article]");
  const images = page.locator("[data-note-images]");
  await expect(images).toBeVisible();
  await expect(article).toContainText("Intro text that stays in the article.");
  await expect(article).toContainText("Outro text that also stays in the article.");
  await expect(article.locator("img")).toHaveCount(0);
  await expect(images.getByRole("img", { name: "pixel" })).toBeVisible();

  const readLayout = () =>
    page.evaluate(() => {
      const article = document.querySelector("[data-note-detail-article]");
      const images = document.querySelector("[data-note-images]");
      if (!article || !images) return null;
      const a = article.getBoundingClientRect();
      const i = images.getBoundingClientRect();
      return {
        article: { left: a.left, right: a.right, top: a.top, bottom: a.bottom },
        images: { left: i.left, right: i.right, top: i.top, bottom: i.bottom },
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      };
    });

  const desktop = await readLayout();
  expect(desktop).not.toBeNull();
  expect(desktop!.images.left).toBeGreaterThanOrEqual(desktop!.article.right - 1);
  expect(desktop!.scrollWidth).toBeLessThanOrEqual(desktop!.clientWidth + 1);

  await page.setViewportSize({ width: 375, height: 812 });
  const mobile = await readLayout();
  expect(mobile).not.toBeNull();
  expect(mobile!.images.top).toBeGreaterThanOrEqual(mobile!.article.bottom - 1);
  expect(mobile!.scrollWidth).toBeLessThanOrEqual(mobile!.clientWidth + 1);
  await expect(page.locator("[data-note-images-strip]")).toHaveAttribute(
    "data-scroll-slider-orientation",
    "horizontal",
  );
});

test("image tiles open a full-size viewer with keyboard navigation", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const first = await uploadImage(page.request);
  const second = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    `Lightbox ${stamp}`,
    [
      `![first](/api/images/${first.id})`,
      `![second](/api/images/${second.id})`,
    ].join("\n\n"),
  );

  await openFullPage(page, note.id);

  const tile = page.getByRole("button", { name: "View image 1 of 2" });
  await tile.click();

  const viewer = page.locator("[data-note-image-lightbox] [role=dialog]");
  await expect(viewer).toBeVisible();
  await expect(page.locator("[data-note-image-lightbox]")).toBeVisible();
  await expect(viewer.getByRole("img", { name: "first" })).toBeVisible();
  await expect(viewer).toContainText("1 / 2");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    viewer.getByRole("button", { name: "Download image" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^first\.(png|jpe?g|webp|gif|avif)$/);

  await viewer.getByRole("button", { name: "Next image" }).click();
  await expect(viewer).toHaveAttribute("aria-label", "Image viewer: second");
  await expect(viewer).toContainText("2 / 2");

  await page.keyboard.press("ArrowLeft");
  await expect(viewer).toHaveAttribute("aria-label", "Image viewer: first");

  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(tile).toBeFocused();
});

test("removing a shared image from one note leaves the other note intact", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const image = await uploadImage(page.request);
  const content = `![shared](/api/images/${image.id})`;
  const first = await createNote(
    page.request,
    `Shared image A ${stamp}`,
    content,
  );
  const second = await createNote(
    page.request,
    `Shared image B ${stamp}`,
    content,
  );

  await openFullPage(page, first.id);
  await page.getByRole("button", { name: /^Remove image 1:/ }).click();
  await expect(page.locator("[data-note-images]")).toHaveCount(0);

  await openFullPage(page, second.id);
  await expect(page.getByRole("img", { name: "shared" })).toBeVisible();
  expect((await page.request.get(`/api/images/${image.id}`)).status()).toBe(200);
});

test("the contents rail truncates long headings without overflowing", async ({
  page,
}) => {
  const stamp = String(Date.now());
  const heading = `A deliberately very long heading ${stamp} that should truncate inside the contents rail rather than widening it`;
  const note = await createNote(
    page.request,
    `Contents overflow ${stamp}`,
    `# ${heading}\n\nIntro paragraph.\n\n## ${heading} continued with even more words`,
  );

  await openFullPage(page, note.id);

  const toc = page.locator("[data-note-detail-toc]").first();
  await expect(toc).toBeVisible();
  const entry = toc.getByRole("button", { name: heading, exact: true });
  await expect(entry).toHaveAttribute("title", heading);

  const layout = await toc.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    docClientWidth: document.documentElement.clientWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }));
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
  expect(layout.docScrollWidth).toBeLessThanOrEqual(layout.docClientWidth + 1);

  const entryLayout = await entry.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(entryLayout.scrollWidth).toBeGreaterThan(entryLayout.clientWidth);
});
