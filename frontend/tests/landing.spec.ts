import { expect, test } from "@playwright/test";

test("public landing is independent of backend and provides real navigation", async ({ page }, info) => {
  await page.route("**/api/auth/me", route=>route.abort());
  await page.goto("/");
  await expect(page.getByRole("heading", { level:1 })).toHaveText(/Stay close.*Keep talking/);
  await expect(page.getByRole("heading", {name:"Start a conversation today."})).toBeVisible();
  await expect(page.getByText("Demonstration only.", {exact:true})).toBeVisible();
  await expect(page.getByRole("heading", {name:"A place for future calls"})).toBeVisible();
  await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Features"}).click();
  await expect(page).toHaveURL(/#features$/);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.screenshot({path:info.outputPath("landing-desktop.png"),fullPage:true,animations:"disabled"});
  await page.getByRole("link",{name:"Create an account"}).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading",{name:"Connection unavailable"})).toBeVisible();
  await page.getByRole("link",{name:"Return to homepage"}).filter({visible:true}).first().click();
  await expect(page).toHaveURL(/\/$/);
});

test("landing is scrollable and fits narrow screens, respecting reduced motion", async ({ page }, info) => {
  await page.setViewportSize({width:320,height:720});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.getByRole("heading", {level:1})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  expect(await page.evaluate(()=>document.documentElement.scrollHeight>innerHeight*3)).toBeTruthy();
  await page.getByRole("heading", {name:"Start a conversation today."}).scrollIntoViewIfNeeded();
  await expect(page.getByRole("heading",{name:"Start a conversation today."})).toBeInViewport();
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.screenshot({path:info.outputPath("landing-mobile.png"),fullPage:true,animations:"disabled"});
  await page.getByRole("link",{name:"Log in",exact:true}).first().click();
  await expect(page).toHaveURL(/\/login$/);
});
