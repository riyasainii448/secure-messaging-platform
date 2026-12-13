import { expect, test, type Page } from "@playwright/test";

test.describe("polished messaging features",()=>{
  test.skip(process.env.TEST_AUTH_LIVE!=="1"||process.env.TEST_AUTH_ISOLATED_DB!=="1","Requires disposable migrated backend");
  async function login(p:Page,user:string){
    await p.goto("/login");await p.getByRole("textbox",{name:"Username",exact:true}).fill(`demo_${user}`);
    await p.getByRole("textbox",{name:"Verification code"}).fill(process.env.TEST_DEMO_OTP??"123456");
    const response=p.waitForResponse(r=>r.url().endsWith("/api/auth/login")&&r.request().method()==="POST");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    if((await response).status()===429){await expect(p.getByRole("button",{name:"Sign in",exact:true})).toBeEnabled({timeout:65000});await p.getByRole("button",{name:"Sign in",exact:true}).click()}
    await expect(p.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
  }
  const history=(p:Page)=>p.getByRole("region",{name:"Message history"});
  const list=(p:Page)=>p.getByRole("list",{name:"Conversations"});
  async function open(p:Page,peer:string){await list(p).getByRole("button",{name:new RegExp(peer)}).click();await expect(p.getByText("Messages update live.",{exact:true})).toBeVisible()}
  test("real time emoji reactions replace, aggregate and persist",async({page,browser})=>{
    test.setTimeout(120000);await login(page,"alice");await open(page,"Bob Example");
    const context=await browser.newContext();
    try{
      const bob=await context.newPage();await login(bob,"bob");await open(bob,"Alice Example");
      const body="Emoji reaction live fixture";
      await page.getByRole("textbox",{name:"Message",exact:true}).fill(body);await page.getByRole("button",{name:"Send message"}).click();
      await expect(history(bob).getByText(body,{exact:true})).toBeVisible();
      const row=(p:Page)=>history(p).locator(".thread-row").filter({hasText:body});
      await row(bob).getByRole("button",{name:/Add reaction to message/}).click();
      await row(bob).getByRole("button",{name:"React 👍"}).click();
      await expect(row(page).getByRole("button",{name:"👍 1 reaction"})).toBeVisible();
      await row(page).getByRole("button",{name:"👍 1 reaction"}).click();
      await expect(row(bob).getByRole("button",{name:"👍 2 reactions"})).toBeVisible();
      await row(bob).getByRole("button",{name:/Add reaction to message/}).click();
      await row(bob).getByRole("button",{name:"React ❤️"}).click();
      await expect(row(page).getByRole("button",{name:"❤️ 1 reaction"})).toBeVisible();
      await bob.reload();await open(bob,"Alice Example");
      await expect(row(bob).getByRole("button",{name:"❤️ 1 reaction"})).toHaveAttribute("aria-pressed","true");
      await row(bob).getByRole("button",{name:"❤️ 1 reaction"}).click();
      await expect(row(page).getByRole("button",{name:"❤️ 1 reaction"})).toHaveCount(0);
    }finally{await context.close()}
  });
  test("profile settings persist and theme follows preference across reload",async({page,browser},info)=>{
    test.setTimeout(120000);await page.setViewportSize({width:1366,height:900});await login(page,"bob");await open(page,"Alice Example");
    const context=await browser.newContext();
    try{
      const alice=await context.newPage();await login(alice,"alice");await open(alice,"Bob Example");
      await page.getByRole("button",{name:"Settings",exact:true}).click();
      await page.getByRole("radio",{name:"Light",exact:true}).check();
      await page.getByRole("button",{name:"Close settings"}).click();
      await page.screenshot({path:info.outputPath("desktop-light.png")});
      await page.getByRole("button",{name:"Conversation details",exact:true}).click();
      const contact=page.getByRole("dialog",{name:"Conversation details"});
      await expect(contact.getByRole("heading",{name:"Alice Example"})).toBeVisible();
      await expect(contact.getByText("Online",{exact:true})).toBeVisible();
      await expect(contact.getByText("Messages are not end-to-end encrypted.")).toBeVisible();
      await page.screenshot({path:info.outputPath("direct-details.png")});
      await contact.getByRole("button",{name:"Back to chat"}).click();
      await expect(contact).toHaveCount(0);
      await page.getByRole("button",{name:"Open profile settings"}).click();
      const dialog=page.getByRole("dialog",{name:"Settings"});
      await expect(dialog.getByText("Coming soon",{exact:true})).toHaveCount(5);
      await dialog.getByRole("textbox",{name:"Display name"}).fill("Bob Refined");
      await dialog.getByRole("button",{name:"Avatar 3",exact:true}).click();
      await dialog.getByRole("button",{name:"Save profile"}).click();await expect(dialog.getByText("Profile saved.")).toBeVisible();
      await expect(alice.getByRole("heading",{name:"Bob Refined",exact:true})).toBeVisible();
      await dialog.getByRole("radio",{name:"Dark",exact:true}).check();
      await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
      await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe("rgb(23, 26, 33)");
      await page.screenshot({path:info.outputPath("settings-dark.png")});
      await dialog.getByRole("button",{name:"Close settings"}).click();
      await page.reload();await open(page,"Alice Example");
      await expect(page.getByText("Bob Refined",{exact:true})).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
      await page.screenshot({path:info.outputPath("desktop-dark.png")});
      await page.setViewportSize({width:320,height:720});
      await expect.poll(()=>history(page).evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)).toBeLessThan(80);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
      await page.screenshot({path:info.outputPath("mobile-dark.png")});
      await page.getByRole("button",{name:"Conversation details"}).click();
      await expect(contact.getByRole("heading",{name:"Alice Example"})).toBeVisible();
      expect(await contact.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
      await page.keyboard.press("Escape");
      await expect(contact).toHaveCount(0);
      await page.getByRole("button",{name:"Back to conversations"}).click();
      await page.getByRole("button",{name:"Settings",exact:true}).click();
      await dialog.getByRole("radio",{name:"System",exact:true}).check();
      await page.emulateMedia({colorScheme:"light"});
      await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe("rgb(247, 248, 250)");
      await page.emulateMedia({colorScheme:"dark"});
      await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe("rgb(23, 26, 33)");
      await dialog.getByRole("radio",{name:"Light",exact:true}).check();
      await expect.poll(()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe("rgb(247, 248, 250)");
      expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
      await page.screenshot({path:info.outputPath("mobile-settings-light.png")});
      await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);
    }finally{await context.close()}
  });
});
