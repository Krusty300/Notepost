import {
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

export const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

export const E2E_CRON_SECRET =
  process.env.CRON_SECRET ?? "e2e-only-cron-secret-please-change-me";

export async function createNote(
  request: APIRequestContext,
  title: string,
  content = "Note body",
  tags: string[] = [],
) {
  const response = await request.post("/api/notes", {
    data: { title, content, tags },
  });

  expect(response.ok(), await response.text()).toBeTruthy();
  return (await response.json()) as {
    id: string;
    title: string;
    content: string;
    tags: string[];
    pinned: boolean;
  };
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
  await expect(page.locator("[data-index]").first()).toBeVisible();
}
