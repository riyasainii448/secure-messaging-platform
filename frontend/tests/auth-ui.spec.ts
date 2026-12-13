import { expect, test, type Page } from "@playwright/test";

type Profile = { id: number; username: string | null; phone_number: string | null; display_name: string; avatar_url: string | null; last_seen_at: null; created_at: number };
const profile = (username = "demo_alice", display = "Alice Example"): Profile => ({
  id: 1, username, phone_number: null, display_name: display, avatar_url: null, last_seen_at: null, created_at: 1000,
});
type ContractOptions = { session?: Profile; loginStatus?: number; registerStatus?: number; logoutStatus?: number; meStatus?: number; delay?: number };
async function contract(page: Page, options: ContractOptions = {}) {
  let current: Profile | undefined = options.session;
  const requests: { path: string; payload: unknown }[] = [];
  await page.route("**/api/auth/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.split("/").at(-1)!;
    const headers = { "access-control-allow-origin": route.request().headers()["origin"] ?? (process.env.TEST_BASE_URL ?? "http://localhost:3000"),
      "access-control-allow-credentials": "true", "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type", "access-control-expose-headers":"retry-after" };
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers }); return; }
    if (options.delay && path !== "me") await new Promise((resolve) => setTimeout(resolve, options.delay));
    if (path === "me") {
      await route.fulfill({ status: options.meStatus ?? (current ? 200 : 401), headers,
        json: current ?? { detail: "Authentication required" } });
      return;
    }
    const payload = route.request().postDataJSON();
    requests.push({ path, payload });
    if (path === "login") {
      const status = options.loginStatus ?? 200;
      if (status === 200) current = profile(payload.username ?? "phone_account", "Alice Example");
      await route.fulfill({ status, headers: { ...headers, ...(status === 429 ? {"retry-after":"2"} : {}) },
        json: status === 200 ? current : { detail: "Invalid demo credentials" } });
    } else if (path === "register") {
      const status = options.registerStatus ?? 201;
      if (status === 201) current = { ...profile(payload.username ?? null, payload.display_name), phone_number: payload.phone_number ?? null, avatar_url: payload.avatar_url ?? null };
      await route.fulfill({ status, headers, json: status === 201 ? current : { detail: status === 409 ? "Identifier is already registered" : "Invalid demo credentials" } });
    } else if (path === "logout") {
      const status = options.logoutStatus ?? 204;
      if (status === 204) { current = undefined; await route.fulfill({ status, headers }); }
      else await route.fulfill({ status, headers, json: { detail: "Unavailable" } });
    } else await route.fulfill({ status: 404, headers });
  });
  // Mocked authentication does not establish an actual backend session.
  await page.route('**/api/conversations**', (route) => route.fulfill({ status: 200, json: [], headers: { 'access-control-allow-origin': (process.env.TEST_BASE_URL ?? "http://localhost:3000"), 'access-control-allow-credentials': 'true' } }));
  return { requests, options };
}
async function signInForm(page: Page) {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
}
async function fillUsername(page: Page, username: string, otp = "123456") {
  await page.getByRole("textbox", { name: "Username", exact: true }).fill(username);
  await page.getByRole("textbox", { name: "Verification code" }).fill(otp);
}
async function startRegistration(page: Page, username = "demo_new", otp = "123456") {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByRole("radio", { name: "Username" }).check();
  await page.getByRole("textbox", { name: "Username", exact: true }).fill(username);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Enter your verification code" })).toBeVisible();
  await page.getByRole("textbox", { name: "Verification code" }).fill(otp);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
}

test("username sign in, session restore, logout and guarded route", async ({ page }) => {
  const { requests } = await contract(page);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await fillUsername(page, "  DEMO_ALICE ");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  expect(requests[0].payload).toEqual({ username: "demo_alice", otp: "123456" });
  await expect(page.getByText("Alice Example")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  await expect(page.getByRole("button",{name:"Sign out",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Open profile settings"}).click();
  await page.getByRole("dialog",{name:"Settings"}).getByRole("region",{name:"Profile settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goto("/chats");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});
test("phone login submits exactly one normalized identifier", async ({ page }) => {
  const { requests } = await contract(page);
  await signInForm(page);
  await page.getByRole("textbox", { name: "Username", exact: true }).fill("unused");
  await page.getByRole("radio", { name: "Phone number" }).check();
  await page.getByRole("textbox", { name: "Phone number", exact: true }).fill("+1 (202) 555-0101");
  await page.getByRole("textbox", { name: "Verification code" }).fill("012345");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  expect(requests[0].payload).toEqual({ phone_number:"+12025550101", otp:"012345" });
});
for (const name of ["alice", "bob", "charlie", "dana"]) {
  test(`demo chooser fills ${name} without submitting`, async ({ page }) => {
    const { requests } = await contract(page);
    await signInForm(page);
    await page.getByText("Try a sample account").click();
    await page.getByRole("button", { name: new RegExp(`demo_${name}`) }).click();
    await expect(page.getByRole("textbox", { name: "Username", exact: true })).toHaveValue(`demo_${name}`);
    expect(requests).toHaveLength(0);
  });
}
test("invalid login format doesn't contact login endpoint", async ({ page }) => {
  const { requests } = await contract(page);
  await signInForm(page);
  await fillUsername(page, "a", "12");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter exactly six digits.")).toBeVisible();
  expect(requests).toHaveLength(0);
});
test("incorrect login code stays on form", async ({ page }) => {
  await contract(page, { loginStatus: 401 });
  await signInForm(page);
  await fillUsername(page, "demo_alice", "000000");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid credentials. Check the identifier and code.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Username", exact: true })).toHaveValue("demo_alice");
});
test("registration submits on final step only and selects local avatar", async ({ page }) => {
  const { requests } = await contract(page);
  await startRegistration(page);
  expect(requests).toHaveLength(0);
  await page.getByRole("textbox", { name: "Display name" }).fill("New Example");
  await page.getByRole("radio", { name: "Avatar 3", exact: true }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  expect(requests[0].payload).toEqual({ username:"demo_new", otp:"123456", display_name:"New Example", avatar_url:"/avatars/avatar-3.svg" });
});
test("registration optional second identifier and back retains values", async ({ page }) => {
  const { requests } = await contract(page);
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByRole("radio", { name: "Username" }).check();
  await page.getByRole("textbox", { name: "Username", exact: true }).fill("demo_new");
  await page.getByRole("checkbox").check();
  await page.getByRole("textbox", { name: "Phone number", exact: true }).fill("+12025550101");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("textbox", { name: "Verification code" }).fill("012345");
  await page.getByRole("button", { name: "Back", exact:true }).click();
  await expect(page.getByRole("textbox", { name: "Username", exact: true })).toHaveValue("demo_new");
  await expect(page.getByRole("textbox", { name: "Phone number", exact: true })).toHaveValue("+12025550101");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("textbox", { name: "Verification code" })).toHaveValue("012345");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("textbox", { name: "Display name" }).fill("New Example");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Chats" })).toBeVisible();
  expect(requests[0].payload).toEqual({ username:"demo_new",phone_number:"+12025550101",otp:"012345",display_name:"New Example",avatar_url:null });
});
test("register 401 restores OTP step and retains name", async ({ page }) => {
  const { options } = await contract(page, { registerStatus:401 });
  await startRegistration(page, "demo_new", "111111");
  await page.getByRole("textbox", { name: "Display name" }).fill("Retained Name");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Incorrect verification code. Try again.")).toBeVisible();
  options.registerStatus = 201;
  await page.getByRole("textbox", { name:"Verification code" }).fill("123456");
  await page.getByRole("button", { name:"Continue" }).click();
  await expect(page.getByRole("textbox", { name:"Display name" })).toHaveValue("Retained Name");
});
test("register 409 returns to identifier step", async ({ page }) => {
  await contract(page, { registerStatus:409 });
  await startRegistration(page);
  await page.getByRole("textbox", { name:"Display name" }).fill("Existing Name");
  await page.getByRole("button", { name:"Create account" }).click();
  await expect(page.getByText("This identifier is already registered. Edit it or sign in.")).toBeVisible();
  await expect(page.getByRole("textbox", { name:"Username", exact:true })).toHaveValue("demo_new");
});
test("rate-limited login disables retry until cooldown", async ({page}) => {
  await contract(page, {loginStatus:429});
  await signInForm(page);
  await fillUsername(page,"demo_alice");
  await page.getByRole("button", {name:"Sign in",exact:true}).click();
  await expect(page.getByRole("button", {name:/Retry in/})).toBeDisabled();
  await expect(page.getByRole("button",{name:"Sign in",exact:true})).toBeEnabled({timeout:6000});
});
test("double click produces only one registration request", async ({page}) => {
  const {requests} = await contract(page, {delay:350});
  await startRegistration(page);
  await page.getByRole("textbox", {name:"Display name"}).fill("New Name");
  await page.getByRole("button",{name:"Create account"}).dblclick();
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
  expect(requests.filter(r=>r.path==="register")).toHaveLength(1);
});
test("logout failure does not pretend to sign out",async({page})=>{
  await contract(page,{session:profile(),logoutStatus:503});
  await page.goto("/chats");
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
  await page.getByRole("button",{name:"Open profile settings"}).click();
  await page.getByRole("dialog",{name:"Settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByText("The server is unavailable. Please retry.")).toBeVisible();
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
});
test("mobile sign out is available only inside the profile",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await contract(page,{session:profile()});
  await page.goto("/chats");
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Sign out",exact:true})).toHaveCount(0);
  await page.getByRole("button",{name:"Mobile profile settings"}).click();
  await page.getByRole("dialog",{name:"Settings"}).getByRole("button",{name:"Sign out",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Sign in"})).toBeVisible();
});
test("session outage never blocks the public form",async({page})=>{
  const {options}=await contract(page,{meStatus:503,loginStatus:503});
  await page.goto("/login");
  await expect(page.getByRole("heading",{name:"Sign in"})).toBeVisible();
  await fillUsername(page,"demo_alice");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByText("The server is unavailable. Please retry.")).toBeVisible();
  delete options.meStatus;options.loginStatus=200;
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
});
for (const width of [320,390,640,768,1024,1440]) {
  test(`responsive login and profile screen at ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:780});
    await contract(page);
    await signInForm(page);
    await page.getByText("Try a sample account").click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    await startRegistration(page);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
    await expect(page.getByRole("button",{name:"Create account"})).toBeVisible();
  });
}
test("keyboard-only login is operable and focus visible", async ({ page }) => {
  await contract(page);
  await signInForm(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", {name:"Return to homepage"}).filter({visible:true}).first()).toBeFocused();
  const usernameRadio=page.getByRole("radio", {name:"Username"});
  for(let i=0;i<3 && !(await usernameRadio.evaluate(el=>el===document.activeElement));i++) await page.keyboard.press("Tab");
  await expect(usernameRadio).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox",{name:"Username",exact:true})).toBeFocused();
  await page.keyboard.type("demo_alice");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox",{name:"Verification code"})).toBeFocused();
  await page.keyboard.type("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
});

test("mobile-first signup waits for session validation and defaults to light",async({page},info)=>{
  await page.emulateMedia({colorScheme:"dark"});
  await page.setViewportSize({width:390,height:844});
  await contract(page);
  await page.route("**/api/auth/me",async route=>{
    await new Promise(resolve=>setTimeout(resolve,1800));
    await route.fallback();
  });
  await page.goto("/");
  await page.getByRole("main").getByRole("link",{name:"Get started",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Create your account"})).toBeVisible({timeout:5000});
  await expect(page.locator("html")).toHaveAttribute("data-theme","light");
  await expect(page.getByRole("radio",{name:"Phone number"})).toBeChecked();
  await page.screenshot({path:info.outputPath("signup-phone.png")});
  await page.getByRole("textbox",{name:"Phone number",exact:true}).fill("+1 202 555 0145");
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByRole("textbox",{name:"Verification code"}).fill("123456");
  await page.screenshot({path:info.outputPath("signup-code.png")});
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByRole("textbox",{name:"Display name"}).fill("River Example");
  await page.getByRole("radio",{name:"Avatar 3",exact:true}).check();
  await page.screenshot({path:info.outputPath("signup-profile.png"),fullPage:true});
  await page.getByRole("button",{name:"Create account"}).click();
  await expect(page.getByRole("heading",{name:"Chats"})).toBeVisible();
});


test("signup and login controls keep a single document", async ({page}) => {
  const {requests}=await contract(page);
  await page.goto("/");
  await page.evaluate(()=>document.documentElement.setAttribute("data-navigation-test","original"));
  await page.getByRole("main").getByRole("link",{name:"Get started",exact:true}).click();
  const phone=page.getByRole("radio",{name:"Phone number"});
  const username=page.getByRole("radio",{name:"Username"});
  await expect(phone).toBeEnabled();
  await username.click();
  await expect(username).toBeChecked();
  await page.getByRole("textbox",{name:"Username",exact:true}).fill("new_user");
  await phone.click();
  await page.getByRole("textbox",{name:"Phone number",exact:true}).fill("9876501234");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Enter your verification code"})).toBeVisible();
  await expect(page.getByText("+919876501234",{exact:true})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-navigation-test","original");
  await page.getByRole("link",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Sign in",exact:true})).toBeVisible();
  await page.getByRole("radio",{name:"Phone number"}).click();
  await page.getByRole("radio",{name:"Username"}).click();
  await fillUsername(page,"demo_alice");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Chats",exact:true})).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-navigation-test","original");
  expect(requests[0].payload).toEqual({username:"demo_alice",otp:"123456"});
});

test("server-rendered auth form cannot submit before hydration",async({browser})=>{
  const context=await browser.newContext({javaScriptEnabled:false});
  try{
    const page=await context.newPage();
    await page.goto("/register");
    await expect(page.getByRole("button",{name:"Continue",exact:true})).toHaveCount(0);
    await page.goto("/login");
    await expect(page.getByRole("button",{name:"Sign in",exact:true})).toHaveCount(0);
  }finally{await context.close()}
});


test("loopback alias keeps auth API on the browser hostname", async ({page})=>{
  await contract(page);
  const url=new URL(process.env.TEST_BASE_URL ?? "http://localhost:3000");
  url.hostname="127.0.0.1";
  await page.goto(new URL("/login",url).href);
  await fillUsername(page,"demo_alice");
  const request=page.waitForRequest(r=>r.url().endsWith("/api/auth/login")&&r.method()==="POST");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  expect(new URL((await request).url()).hostname).toBe("127.0.0.1");
});
