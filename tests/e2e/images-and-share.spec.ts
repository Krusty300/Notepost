import { expect, test, type APIRequestContext } from "@playwright/test";

import { createNote } from "./helpers";

const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);

async function uploadImage(request: APIRequestContext) {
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

test("images are user scoped and deletion strips note references", async ({
  page,
  browser,
}) => {
  const image = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    "Image note",
    `![pixel](/api/images/${image.id})`,
  );

  expect((await page.request.get(`/api/images/${image.id}`)).status()).toBe(200);

  const signedOut = await browser.newContext();
  await signedOut.clearCookies();
  expect(
    (await signedOut.request.get(`/api/images/${image.id}`)).status(),
  ).toBe(401);
  await signedOut.close();

  const deletion = await page.request.delete(`/api/images/${image.id}`);
  expect(deletion.ok(), await deletion.text()).toBeTruthy();

  expect((await page.request.get(`/api/images/${image.id}`)).status()).toBe(404);
  const updated = await (await page.request.get(`/api/notes/${note.id}`)).json();
  expect(updated.content).not.toContain(image.id);
});

test("share links create public previews and can be revoked", async ({
  page,
  browser,
}) => {
  const image = await uploadImage(page.request);
  const note = await createNote(
    page.request,
    "Shared note",
    `Shared body ![pixel](/api/images/${image.id})`,
  );

  const shareResponse = await page.request.post(
    `/api/notes/${note.id}/share`,
    { data: { expiresIn: "7d" } },
  );
  expect(shareResponse.ok(), await shareResponse.text()).toBeTruthy();

  const share = (await shareResponse.json()) as {
    url: string;
    expiresAt: string | null;
  };
  expect(share.expiresAt).not.toBeNull();

  const token = new URL(share.url).searchParams.get("token");
  expect(token).toBeTruthy();

  const publicContext = await browser.newContext();
  await publicContext.clearCookies();
  const previewUrl = `/notes/${note.id}/preview?token=${token}`;

  const preview = await publicContext.request.get(previewUrl);
  expect(preview.status()).toBe(200);
  expect(await preview.text()).toContain("Shared note");

  expect(
    (await publicContext.request.get(`/api/images/${image.id}?token=${token}`))
      .status(),
  ).toBe(200);
  expect(
    (await publicContext.request.get(`/api/images/${image.id}`)).status(),
  ).toBe(401);

  const revoke = await page.request.delete(`/api/notes/${note.id}/share`);
  expect(revoke.ok(), await revoke.text()).toBeTruthy();
  expect((await publicContext.request.get(previewUrl)).status()).toBe(404);

  await publicContext.close();
});
