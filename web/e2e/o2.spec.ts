// O2: owner analytics and the watcher area in a real browser, on the fixture shop.
import { test, expect, devices, type Page } from "@playwright/test";
import { SHOP, post, addShop, verifyShop, watchItem, fire, openAlert, watchersOn } from "./o2-helpers";

const PNG = [0x89, 0x50, 0x4e, 0x47];
const uniq = (p: string) => `${p}-${Date.now().toString(36)}`;
const analytics = async (page: Page, siteId: string, days = 7) => (await (await page.request.get(`/api/sites/${siteId}/analytics?days=${days}`)).json()) as { calls: { total: number; callers: { caller: string; calls: number }[]; other: { calls: number } } };

// ---- Task 8: installable app, offline page, Inbox, nav ----

test("the manifest is served with the exact fields and every icon loads as PNG of its size", async ({ page }) => {
  const r = await page.request.get("/manifest.webmanifest");
  expect(r.status()).toBe(200);
  const m = await r.json();
  expect({ id: m.id, name: m.name, short_name: m.short_name, start_url: m.start_url, scope: m.scope, display: m.display, background_color: m.background_color, theme_color: m.theme_color }).toEqual({
    id: "/app/inbox",
    name: "W3GENT",
    short_name: "W3GENT",
    start_url: "/app/inbox",
    scope: "/",
    display: "standalone",
    background_color: "#0a0d11",
    theme_color: "#0a0d11",
  });
  expect(m.description).toBe("Your agents for the open agentic web: watches, alerts and receipts.");
  for (const icon of m.icons) {
    const png = Buffer.from(await (await page.request.get(icon.src)).body());
    expect([...png.subarray(0, 4)]).toEqual(PNG);
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    expect(`${w}x${h}`).toBe(icon.sizes);
  }
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
});

test("Chromium reports no installability errors on /app/inbox", async ({ page }) => {
  await page.goto("/app/inbox");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = (await cdp.send("Page.getInstallabilityErrors")) as { installabilityErrors: { errorId: string }[] };
  // Playwright's contexts are incognito-like; that one isn't the app's to fix.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});

test("the sidebar lists Who's waiting, Callers, Inbox and Receipts in order, and the badge is on Inbox", async ({ page }) => {
  const { site, stock } = await addShop(page);
  const item = uniq("NAV");
  await page.request.get(`${SHOP}/__item?sku=${item}&n=0`);
  const w = await watchItem(page.request, stock.id, item);
  await page.request.get(`${SHOP}/__item?sku=${item}&n=4`);
  await fire(page.request, w.id);
  await page.goto(`/app/s/${site.id}`);
  const nav = page.getByRole("navigation", { name: "Main" }).first();
  // SaaS refine: the main pages first, then the shown site's pages under My sites (a followed site keeps its public Actions & kit).
  await expect(nav.getByRole("link", { name: "Who's waiting" })).toBeVisible();
  const all = (await nav.getByRole("link").allTextContents()).map((t) => t.replace(/\d+$/, "").trim());
  expect(all.slice(0, 4)).toEqual(["Dashboard", "Inbox", "Waits", "Receipts"]);
  const at = all.indexOf("Overview");
  expect(all.slice(at, at + 5)).toEqual(["Overview", "Who's waiting", "Callers", "Share & reuse", "Health"]);
  await expect(nav.getByRole("link", { name: /^Inbox, \d+ new$/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Inbox" }).getByTestId("nav-unread")).toBeVisible();
});

// Pixel 7's screen and touch, in the config's Chromium (a describe can't switch browsers).
const { defaultBrowserType: _browser, ...pixel7 } = devices["Pixel 7"];
void _browser;
test.describe("on a phone", () => {
  test.use(pixel7);

  test("the inbox shows a waiting alert, Review opens it, Not now moves it out of Waiting", async ({ page }) => {
    const { stock } = await addShop(page);
    const item = uniq("INB");
    await page.request.get(`${SHOP}/__item?sku=${item}&n=0`);
    const w = await watchItem(page.request, stock.id, item);
    await page.request.get(`${SHOP}/__item?sku=${item}&n=2`);
    const url = await fire(page.request, w.id);
    await page.goto("/app/inbox");
    const card = page.getByTestId("waiting-alert").filter({ hasText: item });
    await expect(card).toBeVisible();
    await card.getByRole("link", { name: "Review" }).click();
    await expect(page).toHaveURL(new RegExp(url.replaceAll("/", "\\/") + "$"));
    await page.goto("/app/inbox");
    await page.getByTestId("waiting-alert").filter({ hasText: item }).getByRole("button", { name: "Not now" }).click();
    await expect(page.getByTestId("waiting-alert").filter({ hasText: item })).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("waiting-alert").filter({ hasText: item })).toHaveCount(0);
    await expect(page.locator("main").getByRole("link", { name: new RegExp(item) }).first()).toBeVisible();
  });

  test("offline, a reload of /app/inbox shows the offline page; the inbox shows its last copy when it can't be reached", async ({ page, context }) => {
    await page.goto("/app/inbox");
    await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await expect(page.getByText("Your watches keep running on W3GENT's server")).toBeVisible();
    // The home address (the Dashboard) gets the offline page too.
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await context.setOffline(false);
    await page.goto("/app/inbox");
    await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
    await page.route("**/api/inbox", (r) => r.abort());
    await page.reload();
    await expect(page.getByTestId("inbox-offline")).toContainText("You're offline. Showing what W3GENT had at");
  });

  test("a followed site's tab bar is Overview, Waits, Inbox, More, and More closes with Esc", async ({ page }) => {
    const { site } = await addShop(page);
    await page.goto(`/app/s/${site.id}`);
    const bar = page.locator("nav[aria-label=Main]").last();
    await expect(bar).toBeVisible();
    const words = (await bar.locator("a,button").allTextContents()).map((t) => t.replace(/\d+$/, "").trim());
    expect(words).toEqual(["Overview", "Waits", "Inbox", "More"]);
    await bar.getByRole("button", { name: "More", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "More" });
    await expect(sheet.getByRole("link", { name: "Who's waiting" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "More", exact: true })).toBeFocused();
  });
});

// ---- Task 9: receipts, with Drift Guard silent on an unchanged provider (Task 12) ----

test("a reservation from an alert lands in Receipts, checks valid with the provider, and shows its evidence", async ({ page, context }) => {
  const { stock } = await addShop(page);
  const item = uniq("RCP");
  await page.request.get(`${SHOP}/__item?sku=${item}&n=0`);
  const w = await watchItem(page.request, stock.id, item);
  await page.request.get(`${SHOP}/__item?sku=${item}&n=3`);
  const url = await fire(page.request, w.id);
  await openAlert(page, url);
  await expect(page.getByTestId("alert-still-true")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("drift-review")).toHaveCount(0);
  const button = page.getByRole("button", { name: "Continue at 127.0.0.1:7802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  await page.getByRole("textbox").nth(1).fill("1");
  const popup = context.waitForEvent("page");
  await button.click();
  await (await popup).getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("alert-outcome")).toContainText("SHOP-0001", { timeout: 20_000 });
  await page.goto("/app/receipts");
  const card = page.getByTestId("receipt").first();
  await expect(card).toContainText("SHOP-0001");
  await expect(card).toContainText("From a wait's alert");
  await expect(card.getByTestId("receipt-evidence")).toContainText(/Seen at confirm: stock 3 · revision 1 · source time .+ · declaration [0-9a-f]{12}/);
  await card.getByRole("button", { name: "Check with provider" }).click();
  await expect(card).toContainText("Provider confirms: reserved (checked");
});

test("export downloads w3gent-receipts.json with the receipt", async ({ page }) => {
  await page.goto("/app/receipts");
  const empty = page.getByText(/^No receipts yet\./);
  const exportButton = page.getByRole("button", { name: "Export" });
  await expect(empty.or(exportButton).first()).toBeVisible();
  if (await empty.isVisible()) {
    // A fresh workspace: one receipt, recorded on an alert as the alert page records it.
    const { stock } = await addShop(page);
    const item = uniq("EXP");
    await page.request.get(`${SHOP}/__item?sku=${item}&n=0`);
    const w = await watchItem(page.request, stock.id, item);
    await page.request.get(`${SHOP}/__item?sku=${item}&n=1`);
    const eventId = (await fire(page.request, w.id)).split("/").pop();
    const made = await post(page.request, "/api/action-attempts", { watchEventId: eventId, status: "confirmed", providerReference: "SHOP-0001" });
    expect(made.status(), await made.text()).toBe(200);
    await page.goto("/app/receipts");
  }
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("w3gent-receipts.json");
  const body = JSON.parse(await (await import("node:fs/promises")).readFile((await file.path())!, "utf8"));
  expect(body.format).toBe("w3gent-receipts-v1");
  expect(body.receipts.length).toBeGreaterThan(0);
});

// ---- Task 10: who's waiting and callers ----

test("a verified owner sees who's waiting, and the key is shown once", async ({ page, browser }) => {
  const { site } = await addShop(page);
  await verifyShop(page, site.id);
  const big = uniq("WAIT");
  const small = uniq("ONE");
  await page.request.get(`${SHOP}/__item?sku=${big}&n=0`);
  await page.request.get(`${SHOP}/__item?sku=${small}&n=0`);
  await watchersOn(browser, 3, big);
  await watchersOn(browser, 1, small);
  await page.goto(`/app/s/${site.id}/waiting`);
  await expect(page.getByText(`${big} · 3 watching`)).toBeVisible();
  await expect(page.getByText(small)).toHaveCount(0);
  await page.getByRole("button", { name: "Create a demand key" }).click();
  await expect(page.getByText("Copy this key now; W3GENT shows it once.")).toBeVisible();
  expect(await page.getByTestId("demand-key").inputValue()).toMatch(/^w3dk_[A-Za-z0-9_-]{43}$/);
  await page.reload();
  await expect(page.getByTestId("demand-key")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Replace key" })).toBeVisible();
  await page.getByRole("button", { name: "Revoke key" }).click();
  await expect(page.getByRole("button", { name: "Replace key" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create a demand key" })).toBeVisible();
});

test("Callers counts embed read runs through W3GENT, with the counting date", async ({ page, browser }) => {
  const { site, stock } = await addShop(page);
  await verifyShop(page, site.id);
  const before = (await analytics(page, site.id)).calls.total;
  const share = (await (await post(page.request, `/api/capabilities/${stock.id}/shares`, { embedOrigins: "*", args: { sku: "BAT-1" } })).json()).share;
  const viewer = await browser.newContext();
  const v = await viewer.newPage();
  for (let i = 0; i < 3; i++) {
    await v.goto(`/embed/${share.token}`);
    await expect(v.getByText("BAT-1").first()).toBeVisible({ timeout: 20_000 });
  }
  await viewer.close();
  await expect.poll(async () => (await analytics(page, site.id)).calls.total, { timeout: 20_000 }).toBe(before + 3);
  await page.goto(`/app/s/${site.id}/callers`);
  const table = page.getByTestId("callers-table");
  await expect(table.getByRole("row", { name: /W3GENT/ })).toContainText("through W3GENT");
  await expect(page.getByText(/^Counting since /)).toBeVisible();
});

test("a followed site's Waiting and Callers show the verify card", async ({ page }) => {
  const { site } = await addShop(page);
  for (const part of ["waiting", "callers"]) {
    await page.goto(`/app/s/${site.id}/${part}`);
    await expect(page.getByRole("heading", { name: /^Verify .+ to see who's waiting and who calls it$/ })).toBeVisible();
  }
});

// ---- Task 11: the analytics Overview and the public dashboard ----

test("a verified site's Overview shows real tiles, the period control and a keyboard-reachable chart", async ({ page }) => {
  const { site } = await addShop(page);
  await verifyShop(page, site.id);
  const a = await analytics(page, site.id);
  await page.goto(`/app/s/${site.id}`);
  await expect(page.getByTestId("tile-calls")).toContainText(String(a.calls.total || "—"));
  await expect(page.getByTestId("tile-waiting")).toBeVisible();
  await expect(page.getByTestId("tile-conversion")).toContainText("Alert → receipt");
  const a30 = await analytics(page, site.id, 30);
  await page.getByRole("tab", { name: "30 days" }).click();
  await expect(page.getByTestId("tile-calls")).toContainText(String(a30.calls.total || "—"));
  const day = page.getByTestId("calls-chart").getByRole("button").last();
  await day.focus();
  await expect(page.getByTestId("chart-tip")).toContainText(/calls/);
});

test("the public dashboard shows the tiles and tables with no workspace data", async ({ page, browser }) => {
  const { site } = await addShop(page);
  await verifyShop(page, site.id);
  const link = (await (await post(page.request, `/api/sites/${site.id}/dashboard`)).json()).url as string;
  const workspaceId = (await (await page.request.get("/api/workspace/state")).json()).workspace.id;
  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  await other.goto(link);
  await expect(other.getByTestId("tile-waiting")).toBeVisible();
  await expect(other.getByTestId("tile-calls")).toBeVisible();
  await expect(other.getByRole("heading", { name: "Who's waiting" })).toBeVisible();
  await expect(other.getByRole("heading", { name: "Who called" })).toBeVisible();
  const html = await other.content();
  expect(html).not.toContain(workspaceId);
  expect(html).not.toContain(site.id);
  await stranger.close();
});

// ---- Task 12: Drift Guard and owner alert settings ----

test("an alert on a provider whose declaration changed keeps the provider's window shut until the review is ticked", async ({ page }) => {
  const { stock } = await addShop(page);
  const item = uniq("DRF");
  await page.request.get(`${SHOP}/__item?sku=${item}&n=0`);
  const w = await watchItem(page.request, stock.id, item);
  await page.request.get(`${SHOP}/__item?sku=${item}&n=2`);
  const url = await fire(page.request, w.id);
  // The shop changes its declaration after the watch started (same meaning, different text).
  const decl = await (await page.request.get(SHOP + "/.well-known/w3gent.json")).json();
  await page.request.put(SHOP + "/.well-known/w3gent.json", { data: JSON.stringify(decl, null, 1) });
  try {
    await openAlert(page, url);
    const review = page.getByTestId("drift-review");
    await expect(review).toContainText(/1 thing changed on this site since you set this watch|things changed on this site since you set this watch/, { timeout: 20_000 });
    await expect(review).toContainText("Changed its W3GENT declaration");
    const button = page.getByRole("button", { name: "Continue at 127.0.0.1:7802" });
    await expect(button).toBeDisabled();
    await review.getByLabel("I've reviewed these changes").check();
    await expect(button).toBeEnabled();
  } finally {
    await page.request.get(SHOP + "/__reset");
  }
});

test("owner alerts for a verified site can be turned off and back on in Settings", async ({ page }) => {
  const { site } = await addShop(page);
  await verifyShop(page, site.id);
  await page.goto("/app/settings#notifications");
  const toggle = page.getByRole("switch", { name: /^Owner alerts for / });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  // The switch flips at once; the reload waits for the save it started, as a person would.
  const saved = page.waitForResponse((r) => r.url().endsWith(`/api/sites/${site.id}/owner-alerts`) && r.request().method() === "PATCH");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole("switch", { name: /^Owner alerts for / })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("switch", { name: /^Owner alerts for / }).click();
  await expect(page.getByRole("switch", { name: /^Owner alerts for / })).toHaveAttribute("aria-checked", "true");
});

test("Settings with a hash that isn't a selector loads", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/app/settings#1-not:a selector");
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
