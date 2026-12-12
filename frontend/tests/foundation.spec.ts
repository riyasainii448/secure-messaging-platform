import { expect, test } from "@playwright/test";

test("frontend restores an anonymous session", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({
    status: 401, json: { detail: "Authentication required" },
    headers: { "access-control-allow-origin": (process.env.TEST_BASE_URL ?? "http://localhost:3000"), "access-control-allow-credentials": "true" },
  }));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("frontend handles an unavailable backend", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.abort());
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Username", exact: true })).toBeVisible();
});
