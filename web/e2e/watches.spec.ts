import { test, expect, type Page } from "@playwright/test";
import { SHOP_CATALOG } from "./shop";

// Watches in a real browser, on the fixture shop's declared stock feed (127.0.0.1:8802/api/stock.json).
const SHOP = "http://127.0.0.1:8802";
const SHOP_NET = SHOP + "/fixture_shop";
const W3GENT = "http://localhost:3100";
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

test("a developer watches a part from a declared feed", async ({ page }) => {
  const { stock } = await shopWithCapabilities(page);
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
  await page.goto("/app/capabilities");
  await page.getByTestId("capability-get_stock").getByRole("link", { name: "Watch this" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/watches\\?capability=${stock.id}`));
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
