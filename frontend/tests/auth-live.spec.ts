import { expect, test } from "@playwright/test";

// Only run against an isolated, migrated and seeded copy of the actual FastAPI database.
// Never run registration tests against personal or production data.
test.describe("actual FastAPI authentication journeys", () => {
  test.skip(process.env.TEST_AUTH_LIVE !== "1" || process.env.TEST_AUTH_ISOLATED_DB !== "1",
    "Requires explicit isolated live-auth test environment.");
  const otp = process.env.TEST_DEMO_OTP ?? "123456";
  for (const account of ["alice", "bob", "charlie", "dana"]) {
    test(`real seeded login and logout: ${account}`, async ({ page }) => {
      await page.goto("/login");
      await page.getByRole("textbox", { name: "Username", exact: true }).fill(`demo_${account}`);
      await page.getByRole("textbox", { name: "Demo code" }).fill(otp);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      await expect(page.getByText(`@${"demo_" + account}`)).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await page.goto("/chats");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    });
  }
  test("real registration persists and logout revokes the session", async ({ page }) => {
    const username = `test_${Date.now().toString(36)}`;
    await page.goto("/register");
    await page.getByRole("textbox", {name:"Username",exact:true}).fill(username);
    await page.getByRole("button",{name:"Continue"}).click();
    await page.getByRole("textbox",{name:"Demo code"}).fill(otp);
    await page.getByRole("button",{name:"Continue"}).click();
    await page.getByRole("textbox",{name:"Display name"}).fill("Test Example");
    await page.getByRole("button",{name:"Create account"}).click();
    await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
    await page.reload();
    await expect(page.getByText(`@${username}`)).toBeVisible();
    await page.getByRole("button",{name:"Sign out"}).click();
    await expect(page.getByRole("heading",{name:"Sign in"})).toBeVisible();
  });
});
