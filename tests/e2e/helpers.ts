import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

export const E2E_CRON_SECRET =
  process.env.CRON_SECRET ?? "e2e-only-cron-secret-please-change-me";

export type Notebook = {
  id: string;
  name: string;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
};

export type CreatedNote = {
  id: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  notebookId: string | null;
};

export async function createNotebook(
  request: APIRequestContext,
  name: string,
): Promise<Notebook> {
  const response = await request.post("/api/notebooks", { data: { name } });
  expect(response.status(), await response.text()).toBe(201);

  const data = (await response.json()) as { notebook: Notebook };
  return data.notebook;
}

export async function createNote(
  request: APIRequestContext,
  title: string,
  content = "Note body",
  tags: string[] = [],
  notebookId?: string | null,
): Promise<CreatedNote> {
  const response = await request.post("/api/notes", {
    data: {
      title,
      content,
      tags,
      ...(notebookId === undefined ? {} : { notebookId }),
    },
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as CreatedNote;
}

export async function uploadImage(request: APIRequestContext) {
  const response = await request.post("/api/images", {
    multipart: {
      file: {
        name: "pixel.png",
        mimeType: "image/png",
        buffer: TINY_PNG,
      },
    },
  });

  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as { id: string; name: string };
}

/** Wait for the client Notes grid to finish hydrating before driving focus. */
export async function waitForNotesGrid(page: Page) {
  await expect(page.getByRole("button", { name: "Change view" })).toBeEnabled({
    timeout: 20_000,
  });
  await expect(page.locator("[data-index]").first()).toBeVisible({
    timeout: 20_000,
  });
}

/** Select an option from the shared searchable Combobox component. */
export async function chooseComboboxOption(
  page: Page,
  trigger: Locator,
  optionName: string,
  options: { exact?: boolean } = {},
) {
  await trigger.click();
  await page
    .locator("[data-combobox-panel]")
    .getByRole("option", { name: optionName, exact: options.exact ?? true })
    .click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
}

/** Open the shared header actions popover. */
export async function openNotesMenu(page: Page) {
  await page.getByRole("button", { name: "More actions" }).click();
  const menu = page.getByRole("dialog", { name: "More actions" });
  await expect(menu).toBeVisible();
  return menu;
}

/** Open the scrollable filter menu on the notes page. */
export async function openFilterMenu(page: Page) {
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Filter notes" });
  await expect(menu).toBeVisible();
  return menu;
}

/** Open the note detail actions menu. */
export async function openNoteActions(page: Page) {
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Note actions" });
  await expect(menu).toBeVisible();
  return menu;
}

/** Open Properties from the note detail actions menu. */
export async function openNoteProperties(page: Page) {
  const menu = await openNoteActions(page);
  await menu.getByRole("button", { name: /^Properties\b/ }).click();
  const panel = page.locator("[data-note-properties]");
  await expect(panel).toBeVisible();
  return panel;
}

/** Pick a calendar day in a shared DateField, using the visible grid. */
export async function chooseCalendarDate(
  page: Page,
  trigger: Locator,
  date: string,
  options: { expectTriggerAfter?: boolean } = {},
) {
  await trigger.click();
  const panel = page.locator('[data-calendar-panel][data-calendar-mode="date"]');
  await expect(panel).toBeVisible();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  expect(match, `invalid date ${date}`).toBeTruthy();
  const target = new Date(
    Number(match![1]),
    Number(match![2]) - 1,
    Number(match![3]),
  );
  const name = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(target);
  await panel.getByRole("button", { name, exact: true }).click();
  await expect(panel).toHaveCount(0);
  if (options.expectTriggerAfter !== false) {
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
  }
}

/** Pick a clock time in a shared TimeField. */
export async function chooseCalendarTime(
  page: Page,
  trigger: Locator,
  time: string,
) {
  await trigger.click();
  const panel = page.locator('[data-calendar-panel][data-calendar-mode="time"]');
  await expect(panel).toBeVisible();
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  expect(match, `invalid time ${time}`).toBeTruthy();
  await panel.getByLabel("Hour").selectOption(match![1]);
  await panel.getByLabel("Minute").selectOption(match![2]);
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel).toHaveCount(0);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
}
