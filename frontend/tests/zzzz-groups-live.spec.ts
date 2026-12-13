import { expect, test, type Page } from "@playwright/test";

test.describe("actual group lifecycle",()=>{
  test.skip(process.env.TEST_AUTH_LIVE!=="1"||process.env.TEST_AUTH_ISOLATED_DB!=="1","Requires disposable migrated backend");
  async function login(page:Page,user:string){
    await page.goto("/login");await page.getByRole("textbox",{name:"Username",exact:true}).fill(`demo_${user}`);
    await page.getByRole("textbox",{name:"Verification code"}).fill(process.env.TEST_DEMO_OTP??"123456");
    const loginResponse=page.waitForResponse(r=>r.url().endsWith("/api/auth/login")&&r.request().method()==="POST");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    if((await loginResponse).status()===429){
      await expect(page.getByRole("button",{name:"Sign in",exact:true})).toBeEnabled({timeout:65000});
      await page.getByRole("button",{name:"Sign in",exact:true}).click();
    }
    await expect(page.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
  }
  const list=(p:Page)=>p.getByRole("list",{name:"Conversations"});
  const history=(p:Page)=>p.getByRole("region",{name:"Message history"});
  const details=(p:Page)=>p.getByRole("dialog",{name:"Group details"});
  async function open(p:Page,name:string){await list(p).getByRole("button",{name:new RegExp(name)}).click();await expect(p.getByRole("heading",{name,exact:true})).toBeVisible()}
  async function send(p:Page,body:string){const field=p.getByRole("textbox",{name:"Message",exact:true});await field.fill(body);await p.getByRole("button",{name:"Send message"}).click();await expect(field).toHaveValue("")}
  async function create(p:Page,name:string,member:string){
    await p.getByRole("button",{name:"New group"}).click();
    const dialog=p.getByRole("dialog",{name:"New group"});
    await dialog.getByRole("textbox",{name:"Group name"}).fill(name);
    await expect(dialog.getByRole("button",{name:/Create group/})).toBeDisabled();
    await dialog.getByRole("checkbox",{name:`Select ${member}`}).check();
    await dialog.getByRole("button",{name:"Create group (2 members)"}).click();
    await expect(p.getByRole("heading",{name,exact:true})).toBeVisible();
  }
  test("create, live membership, admin transfer, removal, rejoin boundary",async({page,browser})=>{
    test.setTimeout(120000);
    await login(page,"alice");
    const bc=await browser.newContext(), cc=await browser.newContext();
    try{
      const bob=await bc.newPage(),charlie=await cc.newPage();
      await login(bob,"bob");await login(charlie,"charlie");
      await page.getByRole("button",{name:"Unread",exact:true}).click();
      await create(page,"Launch team","Bob Example");
      await expect(page.getByRole("button",{name:"All",exact:true})).toHaveAttribute("aria-pressed","true");
      await expect(list(page).getByRole("button",{name:/Launch team/})).toBeVisible();
      await open(bob,"Launch team");
      await bob.getByRole("button",{name:"Group details"}).click();
      await expect(details(bob).getByText("Administrator",{exact:true})).toBeVisible();
      await expect(details(bob).getByRole("button",{name:"Add member",exact:true})).toHaveCount(0);
      await expect(details(bob).getByRole("button",{name:"Save name"})).toHaveCount(0);
      await details(bob).getByRole("button",{name:"Close group dialog"}).click();
      await send(page,"Before Charlie joined the group");
      await expect(history(bob).getByText("Before Charlie joined the group",{exact:true})).toBeVisible();
      await expect(history(bob).locator(".thread-row").filter({hasText:"Before Charlie joined the group"}).getByText("Alice Example",{exact:true})).toBeVisible();
      await page.getByRole("button",{name:"Group details"}).click();
      await details(page).getByRole("textbox",{name:"Group name"}).fill("Launch crew");
      await details(page).getByRole("button",{name:"Save name"}).click();
      await expect(bob.getByRole("heading",{name:"Launch crew",exact:true})).toBeVisible();
      await details(page).getByRole("button",{name:"Add member",exact:true}).click();
      await details(page).getByRole("checkbox",{name:"Select Charlie Example"}).check();
      await details(page).getByRole("button",{name:"Add selected member"}).click();
      await expect(details(page).getByRole("list",{name:"Group members"}).getByRole("listitem")).toHaveCount(3);
      await open(charlie,"Launch crew");
      await expect(history(charlie).getByText(/No messages yet/)).toBeVisible();
      await details(page).getByRole("button",{name:"Remove Bob Example"}).click();
      await details(page).getByRole("button",{name:"Confirm removal"}).click();
      await expect(list(bob).getByRole("button",{name:/Launch crew/})).toHaveCount(0);
      await expect(bob.getByText("You are no longer a member of this group.")).toBeVisible();
      await details(page).getByRole("button",{name:"Close group dialog"}).click();
      await send(page,"Only current members receive this");
      await expect(history(charlie).getByText("Only current members receive this",{exact:true})).toBeVisible();
      await page.getByRole("button",{name:"Group details"}).click();
      await details(page).getByRole("button",{name:"Add member",exact:true}).click();
      await details(page).getByRole("checkbox",{name:"Select Bob Example"}).check();
      await details(page).getByRole("button",{name:"Add selected member"}).click();
      await open(bob,"Launch crew");
      await expect(history(bob).getByText(/No messages yet/)).toBeVisible();
      const charlieRow=details(page).getByRole("listitem").filter({hasText:"Charlie Example"});
      await charlieRow.getByRole("button",{name:"Make admin"}).click();
      await expect(charlieRow.getByText("Administrator",{exact:true})).toBeVisible();
      await details(page).getByRole("button",{name:"Leave group"}).click();
      await details(page).getByRole("button",{name:"Confirm leave"}).click();
      await expect(list(page).getByRole("button",{name:/Launch crew/})).toHaveCount(0);
      await charlie.getByRole("button",{name:"Group details"}).click();
      await expect(details(charlie).getByRole("button",{name:"Add member",exact:true})).toBeVisible();
    }finally{await bc.close();await cc.close()}
  });
  test("mobile group dialog fits and can be dismissed",async({page},info)=>{
    test.setTimeout(90000);
    await page.setViewportSize({width:320,height:720});await login(page,"dana");
    await page.getByRole("button",{name:"Calls",exact:true}).click();
    await expect(page.getByRole("dialog",{name:"Calls"}).getByText("Coming soon",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Close quick action"}).click();
    await page.getByRole("button",{name:"Mobile profile settings"}).click();
    await expect(page.getByRole("dialog",{name:"Settings"})).toBeVisible();
    await page.getByRole("button",{name:"Close settings"}).click();
    await page.getByRole("button",{name:"New group"}).click();
    const dialog=page.getByRole("dialog",{name:"New group"});
    await expect(dialog).toBeVisible();
    await page.screenshot({path:info.outputPath("mobile-new-group.png")});
    const box=await dialog.boundingBox();expect(box).not.toBeNull();expect(box!.x>=0&&box!.x+box!.width<=320).toBeTruthy();
    await page.keyboard.press("Escape");await expect(dialog).toHaveCount(0);
    await create(page,"Mobile group","Alice Example");
    await page.getByRole("button",{name:"Group details"}).click();
    await expect(details(page).getByRole("list",{name:"Group members"})).toBeVisible();
    expect(await details(page).evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
    await page.screenshot({path:info.outputPath("mobile-group-details.png")});
    await details(page).getByRole("button",{name:"Close group dialog"}).click();
    await page.getByRole("button",{name:"Back to conversations"}).click();
    await expect(list(page).getByRole("button",{name:/Mobile group/})).toBeVisible();
  });
});
