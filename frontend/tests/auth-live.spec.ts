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
      await page.getByRole("textbox", { name: "Verification code" }).fill(otp);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      await expect(page.getByText(`@${"demo_" + account}`)).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      if(account==="alice"){
        await page.goto("/login");
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByText("@demo_alice")).toBeVisible();
        await page.goto("/register");
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByText("@demo_alice")).toBeVisible();
      }
      await page.getByRole("button", { name: "Sign out" }).click();
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await page.goto("/chats");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    });
  }
  test("real registration persists and logout revokes the session", async ({ page }) => {
    const username = `test_${Date.now().toString(36)}`;
    await page.goto("/register");
    await page.getByRole("radio",{name:"Username"}).check();
    await page.getByRole("textbox", {name:"Username",exact:true}).fill(username);
    await page.getByRole("button",{name:"Continue"}).click();
    await page.getByRole("textbox",{name:"Verification code"}).fill(otp);
    await page.getByRole("button",{name:"Continue"}).click();
    await page.getByRole("textbox",{name:"Display name"}).fill("Test Example");
    await page.getByRole("button",{name:"Create account"}).click();
    await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
    await page.reload();
    await expect(page.getByText(`@${username}`)).toBeVisible();
    await page.getByRole("button",{name:"Sign out"}).click();
    await expect(page.getByRole("heading",{name:"Sign in"})).toBeVisible();
  });

  test("two new phone-first accounts discover each other, chat and restore history", async ({page,browser},info)=>{
    test.setTimeout(120000);
    const stamp=Date.now().toString(36);
    const first="New River "+stamp, second="New Sky "+stamp;
    const secondPhone="+1 202 555 0162";
    const context=await browser.newContext({colorScheme:"dark"});
    const recipient=await context.newPage();
    async function register(p:typeof page,phone:string,name:string,avatar:number){
      await p.goto("/");
      await p.getByRole("main").getByRole("link",{name:"Get started",exact:true}).click();
      await expect(p.getByRole("heading",{name:"Create your account"})).toBeVisible();
      await expect(p.getByRole("radio",{name:"Phone number"})).toBeChecked();
      await p.getByRole("textbox",{name:"Phone number",exact:true}).fill(phone);
      await p.getByRole("button",{name:"Continue"}).click();
      await p.getByRole("textbox",{name:"Verification code"}).fill(otp);
      await p.getByRole("button",{name:"Continue"}).click();
      await p.getByRole("textbox",{name:"Display name"}).fill(name);
      await p.getByRole("radio",{name:"Avatar "+avatar,exact:true}).check();
      const submit=p.waitForResponse(r=>r.url().endsWith("/api/auth/register")&&r.request().method()==="POST");
      await p.getByRole("button",{name:"Create account"}).click();
      if((await submit).status()===429){
        await expect(p.getByRole("button",{name:"Create account"})).toBeEnabled({timeout:65000});
        await p.getByRole("button",{name:"Create account"}).click();
      }
      await expect(p.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
      await expect(p.locator("html")).toHaveAttribute("data-theme","light");
    }
    try{
      await register(page,"+1 202 555 0161",first,2);
      await register(recipient,secondPhone,second,4);
      await page.getByRole("button",{name:"New chat"}).click();
      await page.getByRole("textbox",{name:"Search contacts and users"}).fill(secondPhone);
      await page.getByRole("button",{name:"Add "+second,exact:true}).click();
      await page.getByRole("list",{name:"Your contacts"}).getByRole("button",{name:"Chat with "+second}).click();
      await expect(page.getByRole("heading",{name:second,exact:true})).toBeVisible();
      const body="Hello from a brand new account "+stamp;
      await page.getByRole("textbox",{name:"Message",exact:true}).fill(body);
      await page.getByRole("button",{name:"Send message"}).click();
      await recipient.getByRole("list",{name:"Conversations"}).getByRole("button",{name:new RegExp(first)}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(body,{exact:true})).toBeVisible();
      const senderList=page.getByRole("list",{name:"Conversations"});
      await expect(senderList.getByRole("button",{name:new RegExp(second)})).toBeVisible();
      // Slow down background list refresh; previously this hid the whole list.
      await page.route("**/api/conversations",async route=>{
        await new Promise(resolve=>setTimeout(resolve,700));
        await route.continue().catch(()=>{});
      });
      const reply="Hi! It works "+stamp;
      await recipient.getByRole("textbox",{name:"Message",exact:true}).fill(reply);
      await recipient.getByRole("button",{name:"Send message"}).click();
      await expect(page.getByRole("region",{name:"Message history"}).getByText(reply,{exact:true})).toBeVisible();
      await expect(senderList.getByRole("button",{name:new RegExp(second)})).toBeVisible({timeout:500});
      await expect(senderList.getByRole("button",{name:new RegExp(second)})).toContainText(reply);
      await page.screenshot({path:info.outputPath("new-user-chat.png")});
      await recipient.getByRole("button",{name:"Sign out"}).click();
      await recipient.getByRole("radio",{name:"Phone number"}).check();
      await recipient.getByRole("textbox",{name:"Phone number",exact:true}).fill(secondPhone);
      await recipient.getByRole("textbox",{name:"Verification code"}).fill(otp);
      await recipient.getByRole("button",{name:"Sign in",exact:true}).click();
      await recipient.getByRole("list",{name:"Conversations"}).getByRole("button",{name:new RegExp(first)}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(reply,{exact:true})).toBeVisible();
    }finally{await context.close()}
  });
});
