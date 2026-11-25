import { mkdir } from "node:fs/promises";

import { chromium, type FullConfig } from "@playwright/test";

const STORAGE_PATH = "test-results/e2e-storage.json";

export default async function globalSetup(config: FullConfig) {
  const baseURL =
    (config.projects[0]?.use?.baseURL as string | undefined) ??
    "http://127.0.0.1:3100";

  const browser = await chromium.launch();
  const context = await browser.newContext({ baseURL });

  try {
    const response = await context.request.post("/api/auth/sign-up/email", {
      data: {
        name: "Playwright User",
        email: `playwright-${Date.now()}@example.com`,
        password: "Playwright!2026",
      },
    });

    if (!response.ok()) {
      throw new Error(`E2E sign-up failed: ${await response.text()}`);
    }

    await mkdir("test-results", { recursive: true });
    await context.storageState({ path: STORAGE_PATH });
  } finally {
    await browser.close();
  }
}
