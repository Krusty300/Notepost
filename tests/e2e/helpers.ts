import { expect, type APIRequestContext } from "@playwright/test";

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
