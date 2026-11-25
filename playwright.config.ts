import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    storageState: "test-results/e2e-storage.json",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: "**/mobile-*.spec.ts",
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      testMatch: "**/mobile-*.spec.ts",
    },
    {
      name: "mobile-webkit",
      use: { ...devices["iPhone 13"] },
      testMatch: "**/mobile-*.spec.ts",
    },
  ],
  webServer: {
    command: "npm run test:e2e:server",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL:
        process.env.E2E_DATABASE_URL ??
        "postgresql://notes:notes@localhost:5433/notes_e2e?schema=public",
      BETTER_AUTH_SECRET: "e2e-only-secret-please-change-in-production-123456",
      BETTER_AUTH_URL: baseURL,
      NEXT_PUBLIC_APP_URL: baseURL,
      CRON_SECRET:
        process.env.CRON_SECRET ?? "e2e-only-cron-secret-please-change-me",
    },
  },
});
