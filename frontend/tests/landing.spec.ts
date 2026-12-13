import { expect, test } from "@playwright/test";

test("public landing is independent of backend and provides real navigation", async ({ page }, info) => {
  await page.route("**/api/auth/me", route=>route.abort());
  await page.goto("/");
  await expect(page).toHaveTitle(/Pingnal/);
  await expect(page.getByRole("link",{name:"Pingnal home",exact:true})).toBeVisible();
  await expect(page.getByRole("heading", { level:1 })).toHaveText(/Stay close.*Keep talking/);
  await expect(page.getByRole("heading", {name:"Start a conversation today."})).toBeVisible();
  await expect(page.getByText("Security note.", {exact:true})).toBeVisible();
  await expect(page.getByRole("heading", {name:"A place for future calls"})).toBeVisible();
  await expect(page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Help"})).toBeVisible();
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.screenshot({path:info.outputPath("landing-desktop.png"),fullPage:true,animations:"disabled"});
  await page.getByRole("main").getByRole("link",{name:"Get started",exact:true}).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("heading",{name:"Create your account"})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"Phone number",exact:true})).toBeVisible();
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
  await page.getByRole("main").getByRole("link",{name:"Log in",exact:true}).first().click();
  await expect(page).toHaveURL(/\/login$/);
});


test("public navigation, English selector and playful pages work without authentication",async({page})=>{
  await page.goto("/");
  await page.getByLabel("Language: English").filter({visible:true}).click();
  await expect(page.getByText("More languages coming soon.").filter({visible:true})).toBeVisible();
  const nav=page.getByRole("navigation",{name:"Main navigation"});
  await nav.getByRole("link",{name:"Help",exact:true}).click();
  await expect(page).toHaveURL(/\/help$/);
  await expect(page.getByRole("heading",{name:"How can we help you?"})).toBeVisible();
  await page.getByRole("searchbox",{name:"Search help articles"}).fill("encrypted");
  await page.getByText("Are messages end-to-end encrypted?",{exact:true}).click();
  await expect(page.getByText(/No. Verification uses a fixed code/)).toBeVisible();
  await page.getByRole("searchbox",{name:"Search help articles"}).fill("no-match-xyz");
  await expect(page.getByText("No matching help articles. Try another search.")).toBeVisible();
  await nav.getByRole("link",{name:"Blog",exact:true}).click();
  await expect(page.getByRole("heading",{name:"So... this was an assignment, hehe."})).toBeVisible();
  await expect(page.getByRole("img",{name:/coding desk/})).toBeVisible();
  await nav.getByRole("link",{name:"Developers",exact:true}).click();
  await expect(page.getByRole("heading",{name:/Made by Riya/})).toBeVisible();
  await nav.getByRole("link",{name:"Our mission",exact:true}).click();
  await expect(page.getByRole("heading",{name:/Impress the evaluators/})).toBeVisible();
});

test("mobile public navigation and help center remain usable at 320px",async({page})=>{
  await page.setViewportSize({width:320,height:720});await page.goto("/");
  await page.getByLabel("Open navigation").click();
  const nav=page.getByRole("navigation",{name:"Mobile navigation"});
  await nav.getByLabel("Language: English").click();
  await expect(nav.getByText("More languages coming soon.")).toBeVisible();
  await nav.getByRole("link",{name:"Help",exact:true}).click();
  await expect(page.getByRole("heading",{name:"How can we help you?"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole("searchbox",{name:"Search help articles"}).fill("group");
  await expect(page.getByText("Can I create a group?",{exact:true})).toBeVisible();
});
