import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";

test.describe("real-time messaging with isolated database",()=>{
  test.skip(process.env.TEST_AUTH_LIVE!=="1"||process.env.TEST_AUTH_ISOLATED_DB!=="1","Requires actual disposable API");
  async function login(page:Page,user:string){
    await page.goto("/login");
    await page.getByRole("textbox",{name:"Username",exact:true}).fill(`demo_${user}`);
    await page.getByRole("textbox",{name:"Verification code"}).fill(process.env.TEST_DEMO_OTP??"123456");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
  }
  async function open(page:Page,peer:string){
    await page.getByRole("list",{name:"Conversations"}).getByRole("button",{name:new RegExp(peer)}).click();
    await expect(page.getByText("Messages update live.",{exact:true})).toBeVisible();
  }
  const history=(page:Page)=>page.getByRole("region",{name:"Message history"});
  const composer=(page:Page)=>page.getByRole("textbox",{name:"Message",exact:true});
  async function send(page:Page,body:string){
    await composer(page).fill(body);await page.getByRole("button",{name:"Send message"}).click();
    await expect(composer(page)).toHaveValue("");
  }
  test("live delivery followed by read, typing, and presence",async({page,browser},info)=>{
    await login(page,"alice");await open(page,"Bob Example");
    const context=await browser.newContext();
    try{
      const bob=await context.newPage();await login(bob,"bob");
      await expect(page.getByText("Online",{exact:true})).toBeVisible();
      const body="Realtime delivery before read";
      await bob.bringToFront();
      const api=process.env.NEXT_PUBLIC_API_BASE??"http://localhost:8000/api";
      const response=await page.request.get(`${api}/conversations`);
      const chats=await response.json();
      const cid=chats.find((c:{direct_peer?:{username:string}})=>c.direct_peer?.username==="demo_bob").id;
      const result=await page.request.post(`${api}/conversations/${cid}/messages`,{headers:{Origin:process.env.TEST_BASE_URL??"http://localhost:3000"},data:{body,client_message_id:"live-delivery-toast-001"}});
      expect(result.status()).toBe(201);
      await expect(bob.getByText("New message from Alice Example",{exact:true})).toBeVisible();
      await bob.getByRole("button",{name:"Unread",exact:true}).click();
      const bubble=history(page).locator(".thread-bubble").filter({hasText:body});
      await expect(bubble.getByLabel("Delivered",{exact:true})).toBeVisible();
      await bob.getByRole("button",{name:"Open chat",exact:true}).click();
      await expect(bob.getByRole("button",{name:"All",exact:true})).toHaveAttribute("aria-pressed","true");
      await expect(bob.getByText("Messages update live.",{exact:true})).toBeVisible();await bob.bringToFront();
      await expect(history(bob).getByText(body,{exact:true})).toBeVisible();
      await expect(bubble.getByLabel("Read",{exact:true})).toBeVisible();
      await composer(bob).fill("typing now");
      await expect(page.getByText("Bob Example is typing...",{exact:true})).toBeVisible();
      await expect(page.getByTestId("typing-dots").locator("i")).toHaveCount(3);
      await page.screenshot({path:info.outputPath("typing-bubble.png")});
      await composer(bob).fill("");
      await expect(page.getByText("Bob Example is typing...",{exact:true})).toHaveCount(0);
      await expect(page.getByTestId("typing-dots")).toHaveCount(0);
      const original=history(bob).locator(".thread-row").filter({hasText:body});
      await original.getByRole("button",{name:/Reply to message/}).click();
      const preview=bob.getByLabel("Reply preview");
      await expect(preview).toContainText(body);
      await bob.getByRole("button",{name:"Cancel reply"}).click();
      await expect(preview).toHaveCount(0);
      await original.getByRole("button",{name:/Reply to message/}).click();
      await composer(bob).fill("Realtime reply without refresh");
      await bob.screenshot({path:info.outputPath("quote-composer.png")});
      await bob.getByRole("button",{name:"Send message"}).click();
      await expect(preview).toHaveCount(0);
      const received=history(page).locator(".thread-row").filter({hasText:"Realtime reply without refresh"});
      await expect(received.getByTestId("message-quote")).toContainText(body);
      await expect(received.getByText("Realtime reply without refresh",{exact:true})).toBeInViewport();
      await expect.poll(()=>history(page).evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)).toBeLessThan(80);
      await expect(received.getByRole("button",{name:"Go to quoted message"})).toBeVisible();
      await page.screenshot({path:info.outputPath("quote-delivered.png")});
      await bob.reload();await open(bob,"Alice Example");
      await expect(history(bob).locator(".thread-row").filter({hasText:"Realtime reply without refresh"}).getByTestId("message-quote")).toContainText(body);
      await bob.close();
      await expect(page.getByText("Offline",{exact:true})).toBeVisible();
      await expect(page.getByText(/Last seen /)).toBeVisible();
      await page.getByRole("navigation",{name:"Workspace"}).getByRole("button",{name:"Contacts"}).click();
      const bobContact=page.getByRole("list",{name:"Your contacts"}).getByRole("listitem").filter({hasText:"Bob Example"});
      await expect(bobContact.getByText(/Last seen /)).toBeVisible();
    }finally{await context.close()}
  });
  test("reconnect retrieves message missed while disconnected",async({page,browser})=>{
    await login(page,"alice");await open(page,"Bob Example");
    const context=await browser.newContext();
    try{
      const bob=await context.newPage();
      let blocked=false;let client:WebSocketRoute|undefined;let server:WebSocketRoute|undefined;
      await bob.routeWebSocket("**/ws",route=>{
        if(blocked){route.close({code:1013});return}
        client=route;server=route.connectToServer();
      });
      await login(bob,"bob");await open(bob,"Alice Example");
      blocked=true;client?.close({code:1013});server?.close({code:1013});
      await expect(bob.getByText("Messages update live.",{exact:true})).toHaveCount(0);
      const body="Recovered after websocket interruption";
      await send(page,body);
      await expect(history(bob).getByText(body,{exact:true})).toHaveCount(0);
      blocked=false;await expect(bob.getByText("Messages update live.",{exact:true})).toBeVisible({timeout:15000});
      await expect(history(bob).getByText(body,{exact:true})).toHaveCount(1);
    }finally{await context.close()}
  });
});
