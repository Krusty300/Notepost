import { expect, test } from "@playwright/test";

test("health endpoint reports database connectivity", async ({ page }) => {
  const response = await page.request.get("/api/health");
  const body = await response.json();

  expect(response.ok(), await response.text()).toBeTruthy();
  expect(body).toMatchObject({ status: "ok", database: "up" });
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("security headers are applied to pages", async ({ page }) => {
  const response = await page.request.get("/");
  const headers = response.headers();

  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=()");
});
