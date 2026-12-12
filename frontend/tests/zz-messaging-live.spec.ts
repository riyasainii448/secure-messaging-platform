import { expect, test, type Page } from "@playwright/test";

test.describe("durable messaging with isolated database", () => {
  test.skip(process.env.TEST_AUTH_LIVE !== "1" || process.env.TEST_AUTH_ISOLATED_DB !== "1", "Requires migrated disposable database.");
  async function open(page:Page, user:string, peer:string){
    await page.goto("/login");
    await page.getByRole("textbox",{name:"Username",exact:true}).fill(`demo_${user}`);
    await page.getByRole("textbox",{name:"Demo code"}).fill(process.env.TEST_DEMO_OTP??"123456");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    await page.getByRole("list",{name:"Conversations"}).getByRole("button",{name:new RegExp(peer)}).click();
    await expect(page.getByRole("button",{name:"Refresh messages"})).toBeEnabled();
  }
  test("two users see persisted multiline message after refresh and reload",async({page,browser})=>{
    await open(page,"alice","Bob Example");
    const context=await browser.newContext();
    try{
      const recipient=await context.newPage();
      await open(recipient,"bob","Alice Example");
      const composer=page.getByRole("textbox",{name:"Message",exact:true});
      await composer.fill("   ");
      await expect(page.getByRole("button",{name:"Send message"})).toBeDisabled();
      await composer.fill("Phase four durable message");
      await composer.press("Shift+Enter");
      await composer.pressSequentially("second line");
      await composer.press("Enter");
      const body="Phase four durable message second line";
      const history=page.getByRole("region",{name:"Message history"});
      await expect(history.getByText(body,{exact:true})).toBeVisible();
      await expect(composer).toHaveValue("");
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(body,{exact:true})).toHaveCount(0);
      await recipient.getByRole("button",{name:"Refresh messages"}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(body,{exact:true})).toBeVisible();
      await page.reload();
      await page.getByRole("list",{name:"Conversations"}).getByRole("button",{name:/Bob Example/}).click();
      await expect(history.getByText(body,{exact:true})).toHaveCount(1);
    }finally{await context.close()}
  });
  test("lost response retries the original identifier without duplicate",async({page})=>{
    await open(page,"alice","Bob Example");
    const ids:string[]=[];
    await page.route("**/api/conversations/*/messages",async route=>{
      if(route.request().method()!=="POST"){await route.continue();return}
      ids.push(route.request().postDataJSON().client_message_id);
      if(ids.length===1){const response=await route.fetch();expect(response.status()).toBe(201);await route.abort()}
      else await route.continue();
    });
    const body="Phase four retry after lost response";
    await page.getByRole("textbox",{name:"Message",exact:true}).fill(body);
    await page.getByRole("button",{name:"Send message"}).click();
    await expect(page.getByText("Send not confirmed",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Retry send"}).click();
    await expect(page.getByRole("textbox",{name:"Message",exact:true})).toHaveValue("");
    expect(ids).toHaveLength(2);expect(ids[0]).toBe(ids[1]);
    await page.getByRole("button",{name:"Refresh messages"}).click();
    await expect(page.getByRole("region",{name:"Message history"}).getByText(body,{exact:true})).toHaveCount(1);
  });
  test("group composer on narrow mobile",async({page})=>{
    await page.setViewportSize({width:320,height:720});
    await open(page,"alice","Demo Study Group");
    await page.getByRole("textbox",{name:"Message",exact:true}).fill("Phase four group message");
    await page.getByRole("button",{name:"Send message"}).click();
    await expect(page.getByRole("textbox",{name:"Message",exact:true})).toHaveValue("");
    await expect(page.getByRole("region",{name:"Message history"}).getByText("Phase four group message",{exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    await page.getByRole("button",{name:"Back to conversations"}).click();
    await expect(page.getByRole("list",{name:"Conversations"})).toBeVisible();
  });
});
