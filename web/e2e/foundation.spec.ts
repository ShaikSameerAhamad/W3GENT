import { test, expect } from "@playwright/test";

const ROUTER_LOG = "http://127.0.0.1:8789/log";
const TEST_BACKEND_KEY = "e2e-backend-key-not-a-secret-0001";

// O1: W3GENT's agent lives in the Ask panel; open it first.
async function openAsk(page: import("@playwright/test").Page) {
  if (!(await page.getByTestId("ask-panel").isVisible())) await page.getByRole("button", { name: "Ask W3GENT" }).first().click();
  await expect(page.getByTestId("ask-panel")).toBeVisible();
}

async function ask(page: import("@playwright/test").Page, text: string) {
  await openAsk(page);
  // The runtime's chat input is <input id="ns-input"> with no type attribute.
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill(text);
  await box.press("Enter");
}

test("public agent files are served with CORS", async ({ request }) => {
  for (const path of ["/agent-manifest.json", "/w3gent.network.json", "/links.json"]) {
    const r = await request.get(path);
    expect(r.status(), path).toBe(200);
    expect(r.headers()["access-control-allow-origin"], path).toBe("*");
  }
});

test("Launch Studio opens the app", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Launch Studio" }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Add your site. See who uses it." })).toBeVisible();
});

test("landing renders with no CSP violations", async ({ page }) => {
  const problems: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __csp: string[] }).__csp ??= [];
      (window as unknown as { __csp: string[] }).__csp.push(e.violatedDirective + " " + e.blockedURI);
    });
  });
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text());
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.mouse.wheel(0, 4000);
  await page.waitForTimeout(4000);
  const csp = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
  expect(csp).toEqual([]);
  expect(problems.filter((p) => /Content Security Policy|Couldn't load/.test(p))).toEqual([]);
});

test("agent delegates and reads real workspace state", async ({ page, request }) => {
  await page.goto("/app/settings");
  const id = page.getByTestId("workspace-id");
  await expect(id).toHaveText(/^ws_[0-9a-f]{16}$/, { timeout: 30_000 });
  const workspaceId = (await id.textContent())!.trim();
  await ask(page, "What is in my workspace?");
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText(workspaceId, { timeout: 60_000 });
  // Answers must be readable: dark bubble behind the light text (WCAG AA needs 4.5:1).
  const contrast = await page.locator(".ns-msg.bot").last().evaluate((el) => {
    const rgb = (c: string) => (c.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const lum = (c: string) => {
      const [r, g, b] = rgb(c).map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const s = getComputedStyle(el);
    const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  const activity = page.locator('[data-ns-slot="agents"]');
  await expect(activity).toContainText("network_specialist");
  await expect(activity).toContainText("get_workspace_state");
  const cookie = (await page.context().cookies()).find((c) => c.name === "w3g_ws")!.value;
  const log = JSON.stringify(await (await request.get(ROUTER_LOG)).json());
  expect(log).not.toContain(cookie);
  expect(log).not.toContain(TEST_BACKEND_KEY);
});

test("no cookie shows the cookie message", async ({ page }) => {
  await page.route("**/api/workspace/ensure", async (route) => {
    const response = await route.fetch();
    // route.fetch() shares the context's cookie jar, so drop what it stored to simulate blocked cookies.
    await page.context().clearCookies();
    const headers = { ...response.headers() };
    delete headers["set-cookie"];
    await route.fulfill({ response, headers });
  });
  await page.goto("/app");
  await expect(page.getByText("needs a first-party cookie")).toBeVisible({ timeout: 30_000 });
});

test("backend down keeps public files", async ({ request, page }) => {
  const base = "http://localhost:3101";
  expect((await request.get(base + "/agent-manifest.json")).status()).toBe(200);
  expect((await request.get(base + "/runtime/index.js")).status()).toBe(200);
  await page.goto(base + "/app");
  await expect(page.getByText("Backend unavailable")).toBeVisible({ timeout: 30_000 });
});

test("quota reason reaches the chat", async ({ page }) => {
  await page.goto("/app");
  await ask(page, "quota-test please");
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText("free demo AI", { timeout: 60_000 });
});

test("activity lists workspace.created", async ({ page }) => {
  await page.goto("/app/activity");
  await expect(page.getByText("workspace.created")).toBeVisible({ timeout: 30_000 });
});

test("an activity load failure is shown, not an empty list", async ({ page }) => {
  await page.route("**/api/activity?**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"backend_unavailable"}' }));
  await page.goto("/app/activity");
  await expect(page.getByText("Activity couldn't be loaded")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Nothing has happened in this workspace yet")).toHaveCount(0);
});

test("the new-workspace limit has a readable message", async ({ page }) => {
  await page.route("**/api/workspace/ensure", (route) => route.fulfill({ status: 429, contentType: "application/json", body: '{"ok":false,"reason":"workspace_limit"}' }));
  await page.goto("/app/settings");
  await expect(page.getByText("Too many new workspaces")).toBeVisible({ timeout: 30_000 });
});

// Plan 4 Task 7: Otari is offered as the bring-your-own-key router, and the agent searches the open index.
test("the AI model settings offer Otari", async ({ page }) => {
  await page.goto("/app");
  await openAsk(page);
  await page.getByRole("tab", { name: "AI model settings" }).click();
  const group = page.getByRole("group").filter({ hasText: "AI model settings" });
  await group.locator("summary").first().click();
  // A hosted Otari key (otk_…) is recognised and switches the router to Otari. The value is a fake
  // test string typed into this local page; nothing is saved or sent.
  await page.locator("#ns-key").fill("otk_e2e_fake_not_a_key");
  await expect(page.getByText("Otari key detected. Recommended settings are ready.")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#ns-router")).toHaveValue("https://api.otari.ai/api/v1");
  await page.locator("#ns-key").fill("");
});

test("the agent finds a site in the open index", async ({ page }) => {
  const entries = [1, 2].map((i) => ({ name: `Index site ${i}`, url: `https://index${i}.example`, networkUrls: [`https://index${i}.example/net`], description: "A test site", sources: ["directory"], ownerVerified: false, verifiedAt: null, filesCheckedAt: null, filesCheck: null, nanda: { listed: false, domainVerified: false } }));
  await page.route("**/api/index", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 1, license: "CC0-1.0", entries }) }));
  await page.goto("/app/settings");
  await expect(page.getByTestId("workspace-id")).toHaveText(/^ws_[0-9a-f]{16}$/, { timeout: 30_000 });
  await ask(page, "index-test: which agentic sites are there?");
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText("Index site", { timeout: 60_000 });
});

// Plan 7b: the activity trail is hash-linked.
test("Activity shows the chain intact with its head hash", async ({ page }) => {
  await page.goto("/app/activity");
  const chain = page.getByTestId("activity-chain");
  await expect(chain).toContainText("Chain intact", { timeout: 20_000 });
  await expect(chain).toContainText(/sha256:[0-9a-f]{12}/);
  await expect(chain).toContainText("It is W3GENT's own record, not a third-party attestation.");
  await expect(chain.getByRole("link", { name: "Download audit (JSON)" })).toHaveAttribute("href", "/api/activity/export");
});
