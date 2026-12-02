// O2: shared steps for the owner analytics and watcher-area browser tests, on the fixture shop.
import { expect, type Page, type APIRequestContext, type Browser } from "@playwright/test";
import { SHOP_CATALOG } from "./shop";

export const SHOP = "http://127.0.0.1:8802";
export const SHOP_NET = SHOP + "/fixture_shop";
export const W3GENT = "http://localhost:3100";
export const CRON = "http://127.0.0.1:8788/__scheduled?cron=*+*+*+*+*";
export const post = (req: APIRequestContext, path: string, data: unknown = {}) => req.post(path, { data, headers: { origin: W3GENT } });

export type Cap = { id: string; actionName: string };
// The shop imported in this browser's workspace, with its bridge catalog read.
export async function addShop(page: Page) {
  // The shop's declaration, verification file and stock as the fixture serves them by default.
  await page.request.get(SHOP + "/__reset");
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(SHOP_NET);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_shop")).toBeVisible();
  const site = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP_NET))).json()).sites[0] as { id: string };
  const caps = await post(page.request, `/api/sites/${site.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG });
  expect(caps.status()).toBe(200);
  const list = (await caps.json()).capabilities as Cap[];
  return { site, stock: list.find((c) => c.actionName === "get_stock")!, reserve: list.find((c) => c.actionName === "reserve_item")! };
}

// Publishes this workspace's code on the shop (appending to codes other workspaces published) and checks it.
export async function verifyShop(page: Page, siteId: string, keep: string[] = []) {
  const code = (await (await post(page.request, `/api/sites/${siteId}/verify`)).json()).verification.code as string;
  await page.request.put(SHOP + "/.well-known/w3gent-verify.txt", { data: [...keep, code].join("\n") + "\n" });
  const r = await (await post(page.request, `/api/sites/${siteId}/verify/check`)).json();
  expect(r.verification.status).toBe("verified");
  return code;
}

export async function watchItem(req: APIRequestContext, stockCapId: string, item = "BAT-1") {
  const made = await post(req, "/api/watches", { capabilityId: stockCapId, itemValue: item, field: "stock", op: "gt", value: 0, cadence: 60 });
  expect(made.status(), await made.text()).toBe(200);
  return (await made.json()).watch as { id: string };
}

// Makes the watch due now and runs the every-minute Cron Trigger; returns the newest alert's page.
export async function fire(req: APIRequestContext, watchId: string) {
  await post(req, `/api/watches/${watchId}/pause`);
  await post(req, `/api/watches/${watchId}/resume`);
  expect((await req.get(CRON)).status()).toBe(200);
  await expect.poll(async () => ((await (await req.get(`/api/watches/${watchId}`)).json()).events ?? []).length, { timeout: 20_000 }).toBeGreaterThan(0);
  const d = await (await req.get(`/api/watches/${watchId}`)).json();
  return `/app/watches/${watchId}/event/${d.events[0].id}`;
}

// Opens an alert page and allows the shop's origin if the consent card asks.
export async function openAlert(page: Page, url: string) {
  await page.goto(url);
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  const settled = page.locator('[data-testid="alert-still-true"], [data-testid="alert-changed"]');
  for (let i = 0; i < 3; i++) {
    await expect(allow.or(settled).first()).toBeVisible({ timeout: 20_000 });
    if (await allow.isVisible()) await allow.click();
    else break;
  }
}

// N other browsers that each import the shop and watch an item (for who's waiting).
export async function watchersOn(browser: Browser, n: number, item: string) {
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const { stock } = await addShop(p);
    await watchItem(p.request, stock.id, item);
    await ctx.close();
  }
}
