import { expect, test, type Page } from "@playwright/test";

test.describe("actual workspace with isolated SQLite", () => {
  test.skip(process.env.TEST_AUTH_LIVE !== "1" || process.env.TEST_AUTH_ISOLATED_DB !== "1", "Requires migrated disposable database.");
  async function login(page: Page, name: string) {
    await page.goto("/login");
    await page.getByRole("textbox", {name:"Username",exact:true}).fill(`demo_${name}`);
    await page.getByRole("textbox", {name:"Demo code"}).fill(process.env.TEST_DEMO_OTP ?? "123456");
    await page.getByRole("button", {name:"Sign in",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
  }

  test("seeded conversation list, unread state, search and selected preview", async ({page}) => {
    await login(page,"alice");
    const list=page.getByRole("list",{name:"Conversations"});
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await expect(list.getByRole("button").first()).toContainText("Demo Study Group");
    await expect(list.getByLabel("1 unread messages")).toHaveCount(2);
    await page.getByRole("button",{name:"Unread",exact:true}).click();
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button",{name:"All",exact:true}).click();
    await expect(list.getByRole("listitem")).toHaveCount(4);
    await page.getByRole("textbox",{name:"Search conversations"}).fill("Bob");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await list.getByRole("button",{name:/Bob Example/}).click();
    await expect(page.getByRole("heading",{name:"Bob Example"})).toBeVisible();
    await expect(page.getByRole("region",{name:"Selected conversation"})).toContainText("the demo accounts are ready");
    await expect(page.getByText("Messages update live.")).toBeVisible();
    await page.getByRole("button",{name:"Clear search"}).click();
    await expect(list.getByRole("listitem")).toHaveCount(4);
  });

  test("mobile selection and back navigation do not overflow", async ({page}) => {
    await page.setViewportSize({width:320,height:720});
    await login(page,"alice");
    const list=page.getByRole("list",{name:"Conversations"});
    await expect(list.getByRole("listitem")).toHaveCount(4);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    await list.getByRole("button",{name:/Demo Study Group/}).click();
    await expect(page.getByRole("heading",{name:"Demo Study Group"})).toBeVisible();
    await expect(page.getByText("4 members")).toBeVisible();
    await expect(list).toBeHidden();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    await page.getByRole("button",{name:"Back to conversations"}).click();
    await expect(list).toBeVisible();
  });

  test("add contact, create and retain direct chat after removal", async ({page}) => {
    await login(page,"bob");
    await page.getByRole("button",{name:"New chat"}).click();
    await expect(page.getByRole("heading",{name:"Contacts"})).toBeVisible();
    await page.getByRole("textbox",{name:"Search contacts and users"}).fill("Dana");
    await expect(page.getByRole("button",{name:"Add Dana Example"})).toBeVisible();
    await page.getByRole("button",{name:"Add Dana Example"}).click();
    await expect(page.getByText("Dana Example added to contacts.",{exact:true})).toBeVisible();
    await page.getByRole("list",{name:"Your contacts"}).getByRole("button",{name:"Chat with Dana Example"}).click();
    await expect(page.getByRole("heading",{name:"Dana Example"})).toBeVisible();
    await expect(page.getByRole("region",{name:"Selected conversation"})).toContainText("No messages yet.");
    await page.getByRole("navigation",{name:"Workspace"}).getByRole("button",{name:"Contacts"}).click();
    await page.getByRole("textbox",{name:"Search contacts and users"}).fill("Dana");
    await page.getByRole("button",{name:"Remove Dana Example"}).click();
    await expect(page.getByText("Dana Example removed from contacts.",{exact:true})).toBeVisible();
    await page.getByRole("navigation",{name:"Workspace"}).getByRole("button",{name:"Chats"}).click();
    await expect(page.getByRole("list",{name:"Conversations"}).getByRole("button",{name:/Dana Example/})).toBeVisible();
    await page.reload();
    await expect(page.getByRole("list",{name:"Conversations"}).getByRole("button",{name:/Dana Example/})).toBeVisible();
  });

  test("network failure in conversation request is recoverable", async ({page}) => {
    let fail=true;
    await page.route("**/api/conversations", async route => {
      if(fail) await route.abort(); else await route.continue();
    });
    await login(page,"charlie");
    await expect(page.getByRole("complementary",{name:"Conversation workspace"}).getByRole("alert")).toContainText("Could not reach the server");
    fail=false;
    await page.getByRole("button",{name:"Retry"}).click();
    await expect(page.getByRole("list",{name:"Conversations"}).getByRole("listitem")).toHaveCount(2);
  });
});
