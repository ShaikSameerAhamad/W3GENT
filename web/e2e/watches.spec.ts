import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { SHOP_CATALOG } from "./shop";
import { openAsk } from "./site-nav";
import { receiver, decrypt } from "./push";

// Watches in a real browser, on the fixture shop's declared stock feed (127.0.0.1:7802/api/stock.json).
const SHOP = "http://127.0.0.1:7802";
const SHOP_NET = SHOP + "/fixture_shop";
const W3GENT = "http://localhost:4100";
const post = (page: Page, path: string, data: unknown = {}) => page.request.post(path, { data, headers: { origin: W3GENT } });

export async function shopWithCapabilities(page: Page) {
  await page.request.get(SHOP + "/__reset");
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(SHOP_NET);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_shop")).toBeVisible();
  const site = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP_NET))).json()).sites[0];
  const caps = await post(page, `/api/sites/${site.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG });
  expect(caps.status()).toBe(200);
  const stock = (await caps.json()).capabilities.find((c: { actionName: string }) => c.actionName === "get_stock");
  return { site, stock };
}

test("a browser whose first W3GENT page is Watches or Capabilities gets a workspace, not an error", async ({ page }) => {
  await page.goto("/app/waits");
  await expect(page.getByText("No waits yet.")).toBeVisible();
  await expect(page.getByText("Backend unavailable")).toHaveCount(0);
  await page.context().clearCookies();
  await page.goto("/app/capabilities");
  // With no site yet, Capabilities (now each site's Actions & kit) opens the Dashboard, which has the owner's link.
  await expect(page.getByRole("heading", { name: "Start in one click" })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: /Add a site you run/ })).toBeVisible();
  await expect(page.getByText("Backend unavailable")).toHaveCount(0);
  expect((await page.context().cookies()).some((c) => c.name === "w3g_ws")).toBe(true);
});

test("a developer watches a part from a declared feed", async ({ page }) => {
  const { stock } = await shopWithCapabilities(page);
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
  await page.goto("/app/capabilities#developers");
  await page.getByTestId("capability-get_stock").getByRole("link", { name: "Watch this" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/waits/new\\?capability=${stock.id}`));
  const composer = page.getByTestId("watch-composer");
  const consent = page.getByRole("dialog");
  if (await consent.isVisible().catch(() => false)) await consent.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(composer.getByText("Now: stock 0")).toBeVisible({ timeout: 20_000 });
  await composer.getByLabel("Comparison").selectOption("gt");
  await composer.getByLabel("Value").fill("0");
  await composer.getByRole("button", { name: "Preview" }).click();
  await expect(composer.getByTestId("watch-true-now")).toHaveText("Not true now (stock is 0).", { timeout: 20_000 });
  await expect(composer.getByTestId("watch-draft")).toContainText("offers reserve_item in Fixture shop's own window");
  await composer.getByRole("button", { name: "Activate watch" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Activate", exact: true }).click();
  const card = page.getByTestId("watch-card");
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId("watch-status")).toHaveText("Active");
  await expect(card.getByTestId("watch-last-value")).toHaveText("0 (not true)");
  await expect(card.getByTestId("watch-last-checked")).not.toHaveText("never");
  await expect(card).toContainText("Fixture shop: BAT-1 stock > 0");
});

// Plan 6 Task 7: the alert path, with the Worker's real Cron Trigger and real encrypted pushes.
const PUSH = "http://127.0.0.1:7805";
const CRON = "http://127.0.0.1:7788/__scheduled?cron=*+*+*+*+*";
type Push = { path: string; body: string; headers: Record<string, string> };
const pushesOf = async (req: APIRequestContext): Promise<Push[]> => (await req.get(PUSH + "/__pushes")).json();

// A workspace with the shop, a push subscription on the stub push service, and an active watch
// "BAT-1 stock > 0" whose baseline is false.
async function watching(page: Page) {
  const { stock } = await shopWithCapabilities(page);
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
  await page.request.get(PUSH + "/__pushes?reset=1");
  const r = receiver();
  const sub = await post(page, "/api/push/subscriptions", { endpoint: `${PUSH}/push/${Date.now()}`, keys: r.keys });
  expect(sub.status(), await sub.text()).toBe(200);
  const made = await post(page, "/api/watches", { capabilityId: stock.id, itemValue: "BAT-1", field: "stock", op: "gt", value: 0, cadence: 60 });
  expect(made.status(), await made.text()).toBe(200);
  return { r, watch: (await made.json()).watch as { id: string } };
}
// Makes the watch due now (resume sets due_at) and runs the every-minute Cron Trigger.
async function runCron(req: APIRequestContext, watchId: string) {
  await req.post(`/api/watches/${watchId}/pause`, { headers: { origin: W3GENT } });
  await req.post(`/api/watches/${watchId}/resume`, { headers: { origin: W3GENT } });
  expect((await req.get(CRON)).status()).toBe(200);
}
async function alertUrl(req: APIRequestContext, watchId: string) {
  const d = await (await req.get(`/api/watches/${watchId}`)).json();
  return `/app/waits/${watchId}/alert/${d.events[0].id}`;
}
async function openAlert(page: Page, url: string) {
  await page.goto(url);
  // The consent card shows unless this tab already allowed the shop's origin (remembered per session).
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  const settled = page.locator('[data-testid="alert-still-true"], [data-testid="alert-changed"]');
  await expect(allow.or(settled).first()).toBeVisible({ timeout: 20_000 });
  if (await allow.isVisible()) await allow.click();
}
const attemptStatuses = async (req: APIRequestContext) =>
  ((await (await req.get("/api/activity")).json()).items as { kind: string; detail: { status?: string } }[]).filter((a) => a.kind === "action.attempt").map((a) => a.detail.status);

test("closed tab: one push for a change, none on a replay, and the alert leads to the provider's window", async ({ page, context }) => {
  const { r, watch } = await watching(page);
  const api = context.request;
  await page.close();
  // Every W3GENT tab is closed; the provider's stock changes.
  await api.get(SHOP + "/__stock?n=3&rev=7");
  await runCron(api, watch.id);
  await expect.poll(async () => (await pushesOf(api)).length, { timeout: 20_000 }).toBe(1);
  const [first] = await pushesOf(api);
  expect(first.headers["content-encoding"]).toBe("aes128gcm");
  expect(first.headers.authorization).toMatch(/^vapid t=.+, k=.+$/);
  const payload = decrypt(first.body, r);
  expect(payload.title).toBe("BAT-1 back in stock · Fixture shop");
  expect(payload.body).toMatch(/^Now: 3 in stock \(seen \d\d:\d\d UTC\)\. Nothing is reserved; open to recheck and decide\.$/);
  expect(payload.tag).toBe("watch-" + watch.id); // O2: one tag per watch, so a second alert renotifies
  expect(payload.url).toMatch(new RegExp(`^/app/waits/${watch.id}/alert/wev_[0-9a-f]{12}$`));
  // The same state seen again: no second alert.
  await runCron(api, watch.id);
  await new Promise((res) => setTimeout(res, 2000));
  expect((await pushesOf(api)).length).toBe(1);
  // Opening the notification: recheck, then the shop's own window.
  const fresh = await context.newPage();
  await openAlert(fresh, payload.url);
  await expect(fresh.getByTestId("alert-still-true")).toContainText("stock is 3", { timeout: 20_000 });
  const button = fresh.getByRole("button", { name: "Continue at 127.0.0.1:7802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  await expect(fresh.getByRole("textbox").first()).toHaveValue("BAT-1");
  await fresh.getByRole("textbox").nth(1).fill("1");
  const popupPromise = context.waitForEvent("page");
  await button.click();
  const popup = await popupPromise;
  await expect(popup.getByText("Caller: localhost:4100")).toBeVisible({ timeout: 20_000 });
  await popup.getByRole("button", { name: "Confirm" }).click();
  await expect(fresh.getByTestId("alert-outcome")).toContainText("SHOP-0001", { timeout: 20_000 });
  await expect(button).toBeDisabled();
  expect(await attemptStatuses(api)).toEqual(["confirmed"]);
  const detail = await (await api.get(`/api/watches/${watch.id}`)).json();
  expect(detail.events.length).toBe(1);
  expect(detail.events[0].seenAt).toBeTruthy();
});

test("the alert says it changed and offers nothing when the stock is gone again", async ({ page }) => {
  const { watch } = await watching(page);
  await page.request.get(SHOP + "/__stock?n=3&rev=7");
  await runCron(page.request, watch.id);
  await expect.poll(async () => (await pushesOf(page.request)).length, { timeout: 20_000 }).toBe(1);
  await page.request.get(SHOP + "/__stock?n=0&rev=8");
  await openAlert(page, await alertUrl(page.request, watch.id));
  await expect(page.getByTestId("alert-changed")).toHaveText("This changed since the alert: stock is now 0.", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: /Continue at/ })).toHaveCount(0);
});

test("cancel stores the cancel and nothing else; a window closed without an answer is unknown and can't be retried", async ({ page, context }) => {
  const { watch } = await watching(page);
  await page.request.get(SHOP + "/__stock?n=2&rev=9");
  await runCron(page.request, watch.id);
  await expect.poll(async () => (await pushesOf(page.request)).length, { timeout: 20_000 }).toBe(1);
  await openAlert(page, await alertUrl(page.request, watch.id));
  const button = page.getByRole("button", { name: "Continue at 127.0.0.1:7802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("textbox").nth(1).fill("1");
  let popupPromise = context.waitForEvent("page");
  await button.click();
  let popup = await popupPromise;
  await popup.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("alert-outcome")).toContainText("Cancelled. Nothing was done.", { timeout: 20_000 });
  expect(await attemptStatuses(page.request)).toEqual(["cancelled"]);
  // A cancel doesn't lock the page: try again, and this time the window closes without an answer.
  await expect(button).toBeEnabled();
  popupPromise = context.waitForEvent("page");
  await button.click();
  popup = await popupPromise;
  await expect(popup.getByText("Caller: localhost:4100")).toBeVisible({ timeout: 20_000 });
  await popup.close();
  await expect(page.getByTestId("alert-outcome")).toContainText("We couldn't confirm the result. Don't retry; check with Fixture shop.", { timeout: 20_000 });
  await expect(button).toBeDisabled();
  expect(await attemptStatuses(page.request)).toEqual(["unknown", "cancelled"]);
  // A reload (or a second click on the notification) doesn't offer the action again.
  await openAlert(page, page.url().replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByTestId("alert-outcome")).toContainText("We couldn't confirm the result. Don't retry; check with Fixture shop.", { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Continue at 127.0.0.1:7802" })).toBeDisabled();
});

// Live test, 19 Dec: the provider answers only when its window closes, so a reload before then lost the
// receipt and offered the action again, which could book twice.
test("leaving the page while the provider's window is open warns, then locks the action as unknown", async ({ page, context }) => {
  const { watch } = await watching(page);
  await page.request.get(SHOP + "/__stock?n=2&rev=9");
  await runCron(page.request, watch.id);
  await expect.poll(async () => (await pushesOf(page.request)).length, { timeout: 20_000 }).toBe(1);
  await openAlert(page, await alertUrl(page.request, watch.id));
  const button = page.getByRole("button", { name: "Continue at 127.0.0.1:7802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  // One unit to start with; the provider's window shows it before anything is done.
  await expect(page.getByRole("textbox").nth(1)).toHaveValue("1");
  const popupPromise = context.waitForEvent("page");
  await button.click();
  const popup = await popupPromise;
  await expect(popup.getByText("Caller: localhost:4100")).toBeVisible({ timeout: 20_000 });
  const asked: string[] = [];
  page.on("dialog", (d) => {
    asked.push(d.type());
    void d.accept();
  });
  await page.reload();
  expect(asked).toEqual(["beforeunload"]);
  await expect.poll(() => attemptStatuses(page.request), { timeout: 20_000 }).toEqual(["unknown"]);
  await openAlert(page, await alertUrl(page.request, watch.id));
  await expect(page.getByTestId("alert-outcome")).toContainText("Don't retry; check with Fixture shop.", { timeout: 20_000 });
  await expect(button).toBeDisabled();
});

test("an erroring feed backs off and says so", async ({ page }) => {
  const { watch } = await watching(page);
  await page.request.get(SHOP + "/__stock?fail=503");
  await runCron(page.request, watch.id);
  const read = async () => (await (await page.request.get(`/api/watches/${watch.id}`)).json()).watch;
  await expect.poll(async () => (await read()).failures, { timeout: 20_000 }).toBe(1);
  const w = await read();
  expect(w.lastError).toBe("http_error");
  expect(Date.parse(w.dueAt) - Date.parse(w.lastCheckedAt)).toBe(120_000);
  expect((await pushesOf(page.request)).length).toBe(0);
  await page.goto(`/app/waits/${watch.id}`);
  await expect(page.getByTestId("watch-card")).toContainText("Last check failed: the feed answered with an error.");
  await page.request.get(SHOP + "/__stock?n=0&rev=2");
});

// Plan 6 Task 8: W3GENT's agent drafts a watch and activates it only after the runtime's confirmation.
async function askAgent(page: Page, text: string) {
  await openAsk(page);
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill(text);
  await box.press("Enter");
}

test("the agent drafts a watch and activates it only after confirmation", async ({ page }) => {
  await shopWithCapabilities(page);
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
  await page.goto("/app");
  const chat = page.locator('[data-ns-slot="chat"]');
  const review = page.locator("dialog[open]");
  await askAgent(page, "watch-test: tell me when BAT-1 is in stock");
  await expect(review).toContainText("Start this watch", { timeout: 30_000 });
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(chat).toContainText("The watch was not activated.", { timeout: 30_000 });
  expect((await (await page.request.get("/api/watches")).json()).watches).toEqual([]);
  await askAgent(page, "watch-test: tell me when BAT-1 is in stock, please");
  await expect(review).toContainText("Start this watch", { timeout: 30_000 });
  await review.getByRole("button", { name: "Start watch", exact: true }).click();
  await expect(chat).toContainText(/Watch activated: wat_[0-9a-f]{12}/, { timeout: 30_000 });
  const watches = (await (await page.request.get("/api/watches")).json()).watches;
  expect(watches.length).toBe(1);
  expect(watches[0].describe.title).toBe("Fixture shop: BAT-1 stock > 0");
});

// Plan 7 Task 5: a watch started from another site's window, as W3GENT's own app shows it.
async function unlinkedWatch(page: Page) {
  await page.request.get(SHOP + "/__reset");
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
  await page.goto("/app/waits");
  await expect(page.getByText("No waits yet.")).toBeVisible();
  const made = await post(page, "/api/watches/external", { provider: SHOP, item: "BAT-1", field: "stock", op: "gt", value: 0, cadence: 60, requestedBy: "http://127.0.0.1:7806" });
  expect(made.status(), await made.text()).toBe(200);
  return (await made.json()).watch as { id: string; siteId: string | null };
}

test("a watch started elsewhere shows who asked for it", async ({ page }) => {
  const w = await unlinkedWatch(page);
  expect(w.siteId).toBeNull();
  await page.goto("/app/waits");
  await expect(page.getByTestId("wait-row")).toContainText("started from 127.0.0.1:7806");
  await page.getByTestId("wait-row").click();
  await expect(page.getByTestId("watch-card")).toContainText("Started from 127.0.0.1:7806");
});

// Live test, 18 Dec: a watch started in the chat or from another site has no site record, and its
// alert was a dead end. Now it offers to read the provider's actions (each contact allowed), then
// the provider's own action, as for any linked watch.
test("an unlinked watch's alert sets up the provider's action, after the person allows it", async ({ page }) => {
  const w = await unlinkedWatch(page);
  await page.request.get(SHOP + "/__stock?n=3&rev=7");
  await runCron(page.request, w.id);
  await expect.poll(async () => (await (await page.request.get(`/api/watches/${w.id}`)).json()).events.length, { timeout: 20_000 }).toBe(1);
  await openAlert(page, await alertUrl(page.request, w.id));
  await expect(page.getByTestId("alert-still-true")).toContainText("stock is 3", { timeout: 20_000 });
  const prep = page.getByTestId("alert-prepare");
  await expect(prep).toContainText("Fixture shop lets you reserve from here");
  await expect(page.getByRole("button", { name: /Continue at/ })).toHaveCount(0);
  await prep.getByRole("button", { name: "Set up Reserve on Fixture shop" }).click();
  const action = page.getByRole("button", { name: /Continue at 127\.0\.0\.1:7802|Reserve on Fixture shop/ });
  // Every contact with the shop is asked first.
  for (let i = 0; i < 6 && !(await action.isVisible()); i++) {
    const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
    if (await allow.isVisible()) await allow.click();
    else await page.waitForTimeout(1000);
  }
  await expect(action).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("alert-prepare")).toHaveCount(0);
});

test("the alert page reads its event by id", async ({ page }) => {
  const w = await unlinkedWatch(page);
  await page.request.get(SHOP + "/__stock?n=3&rev=7");
  await runCron(page.request, w.id);
  await expect.poll(async () => (await (await page.request.get(`/api/watches/${w.id}`)).json()).events.length, { timeout: 20_000 }).toBe(1);
  const url = await alertUrl(page.request, w.id);
  const eid = url.split("/").pop();
  const read = page.waitForRequest((r) => r.url().endsWith(`/api/watches/${w.id}/events/${eid}`));
  await page.goto(url);
  await read;
  await page.goto(`/app/waits/${w.id}/alert/wev_${"0".repeat(12)}`);
  await expect(page.getByText("This alert isn't in this browser's workspace.")).toBeVisible();
});

test("an empty condition value is refused, not read as 0", async ({ page }) => {
  const { stock } = await shopWithCapabilities(page);
  await page.goto(`/app/waits/new?capability=${stock.id}`);
  const composer = page.getByTestId("watch-composer");
  const consent = page.getByRole("dialog");
  if (await consent.isVisible().catch(() => false)) await consent.getByRole("button", { name: "Allow", exact: true }).click();
  await composer.getByLabel("Value").fill("");
  await expect(composer.getByText("Enter a number.")).toBeVisible();
  await expect(composer.getByRole("button", { name: "Preview" })).toBeDisabled();
});
