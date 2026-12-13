import { expect, test } from "@playwright/test";

// Only run against an isolated, migrated and seeded copy of the actual FastAPI database.
// Never run registration tests against personal or production data.
test.describe("actual FastAPI authentication journeys", () => {
  test.skip(process.env.TEST_AUTH_LIVE !== "1" || process.env.TEST_AUTH_ISOLATED_DB !== "1",
    "Requires explicit isolated live-auth test environment.");
  const otp = process.env.TEST_DEMO_OTP ?? "123456";
  for (const account of ["alice", "bob", "charlie", "dana"]) {
    test(`real seeded login and logout: ${account}`, async ({ page }) => {
      await page.goto("/chats");
      await expect(page).toHaveURL(/\/login$/);
      await page.getByRole("textbox", { name: "Username", exact: true }).fill(`demo_${account}`);
      await page.getByRole("textbox", { name: "Verification code" }).fill(otp);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      await expect(page.getByText(`@${"demo_" + account}`)).toBeVisible();
      await page.reload();
      await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
      if(account==="alice"){
        await page.goto("/");
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByText("@demo_alice")).toBeVisible();
        await page.goto("/login");
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByText("@demo_alice")).toBeVisible();
        await page.goto("/register");
        await expect(page).toHaveURL(/\/chats$/);
        await expect(page.getByText("@demo_alice")).toBeVisible();
      }
      await page.getByRole("button",{name:"Open profile settings"}).click();
      await page.getByRole("dialog",{name:"Settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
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
    await page.getByRole("button",{name:"Open profile settings"}).click();
    await page.getByRole("dialog",{name:"Settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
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
      await expect(p.locator("html")).toHaveAttribute("data-theme","dark");
    }
    try{
      await register(page,"+1 202 555 0161",first,2);
      await expect(page.getByRole("button",{name:/Note to Self/})).toBeVisible();
      await page.screenshot({path:info.outputPath("empty-dashboard-dark.png")});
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
      await page.getByLabel("Choose attachment",{exact:true}).setInputFiles({name:"notes.txt",mimeType:"text/plain",buffer:Buffer.from("Real attachment fixture")});
      await expect(page.getByLabel("Attachment preview")).toContainText("notes.txt");
      await page.getByRole("button",{name:"Send message"}).click();
      const downloadLink=recipient.getByRole("link",{name:"Download notes.txt",exact:true});
      await expect(downloadLink).toBeVisible();
      const download=await recipient.request.get((await downloadLink.getAttribute("href"))!);
      expect(await download.text()).toBe("Real attachment fixture");
      // Synthetic camera stream only: no actual device camera access.
      await page.evaluate(()=>{
        Object.defineProperty(navigator.mediaDevices,"getUserMedia",{configurable:true,value:async()=>{
          const canvas=document.createElement("canvas");canvas.width=320;canvas.height=240;
          const ctx=canvas.getContext("2d")!;ctx.fillStyle="#4270aa";ctx.fillRect(0,0,320,240);
          const stream=canvas.captureStream(10);
          const timer=setInterval(()=>{if(stream.getVideoTracks()[0].readyState==="ended"){clearInterval(timer);return}ctx.fillRect(0,0,320,240)},100);
          stream.getVideoTracks()[0].addEventListener("ended",()=>clearInterval(timer));
          return stream;
        }});
      });
      await page.getByLabel("Add attachment").click();
      await page.getByRole("button",{name:"Open camera"}).click();
      const camera=page.getByRole("dialog",{name:"Take a photo"});
      await camera.getByRole("button",{name:"Capture photo"}).click();
      await expect(camera).toHaveCount(0);
      await expect(page.getByLabel("Attachment preview").getByRole("img",{name:"Selected photo preview"})).toBeVisible();
      await page.getByRole("button",{name:"Send message"}).click();
      const photo=recipient.getByRole("img",{name:/photo-.*\.jpg/});
      await expect(photo).toBeVisible();
      await expect.poll(()=>photo.evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
      await recipient.screenshot({path:info.outputPath("received-photo.png")});
      await recipient.getByRole("button",{name:"Open profile settings"}).click();
      await recipient.getByRole("dialog",{name:"Settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
      await recipient.getByRole("radio",{name:"Phone number"}).check();
      await recipient.getByRole("textbox",{name:"Phone number",exact:true}).fill(secondPhone);
      await recipient.getByRole("textbox",{name:"Verification code"}).fill(otp);
      await recipient.getByRole("button",{name:"Sign in",exact:true}).click();
      await recipient.getByRole("list",{name:"Conversations"}).getByRole("button",{name:new RegExp(first)}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(reply,{exact:true})).toBeVisible();
      await expect(recipient.getByRole("link",{name:"Download notes.txt",exact:true})).toBeVisible();
      await recipient.getByRole("button",{name:"New chat"}).click();
      await recipient.getByRole("textbox",{name:"Search contacts and users"}).fill("Note to Self");
      await recipient.getByRole("button",{name:/Note to Self/}).click();
      await expect(recipient.getByRole("heading",{name:"Note to Self",exact:true})).toBeVisible();
      await recipient.getByRole("textbox",{name:"Message",exact:true}).fill("Private note fixture");
      await recipient.getByLabel("Choose emoji").click();
      await recipient.getByRole("button",{name:"Insert 🎉"}).click();
      await recipient.getByRole("button",{name:"Send message"}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(/Private note fixture/)).toBeVisible();
      await recipient.reload();
      await recipient.getByRole("list",{name:"Conversations"}).getByRole("button",{name:/Note to Self/}).click();
      await expect(recipient.getByRole("region",{name:"Message history"}).getByText(/Private note fixture/)).toBeVisible();
    }finally{await context.close()}
  });
});
