// O3: the Export kit and the call hook in a real browser, on the fixture shop.
import { test, expect, devices } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SHOP, addShop, verifyShop, post } from "./o2-helpers";

const kitOf = async (page: import("@playwright/test").Page) => page.locator("#kit");

test("an unverified site previews the kit, without the hook", async ({ page }) => {
  const { site } = await addShop(page);
  await page.goto(`/app/s/${site.id}/actions#developers`);
  const kit = await kitOf(page);
  await kit.getByRole("button", { name: "Make the kit" }).click();
  await expect(kit.getByTestId("kit-file")).toContainText("name: fixture");
  await expect(kit.getByRole("tab", { name: "bridge/w3gent-calls.js" })).toHaveCount(0);
  await expect(kit.getByRole("link", { name: "Verify first" })).toBeVisible();
});

test("a verified owner copies and downloads the kit, checks a feed, and sees a hook report in Callers", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { site } = await addShop(page);
  await verifyShop(page, site.id);
  // The shop's totals are shared by every test that verified it, so the empty state is served here.
  await page.route("**/analytics?days=30", async (route) => {
    const r = await route.fetch();
    const body = await r.json();
    await route.fulfill({ response: r, json: { ...body, calls: { ...body.calls, total: 0, callers: [], other: { calls: 0, callers: 0 }, hook: { installed: false, lastReportAt: null, droppedToday: false } } } });
  });
  await page.goto(`/app/s/${site.id}/callers`);
  await expect(page.getByRole("link", { name: "Get the call hook" })).toBeVisible();
  await page.getByRole("link", { name: "Get the call hook" }).click();
  await expect(page).toHaveURL(/actions#kit$/);
  const kit = await kitOf(page);
  await kit.getByRole("button", { name: "Make the kit" }).click();
  await kit.getByRole("tab", { name: "bridge/w3gent-calls.js" }).click();
  await kit.getByRole("button", { name: "Copy" }).click();
  const hook = await page.evaluate(() => navigator.clipboard.readText());
  const key = hook.match(/w3rk_[A-Za-z0-9_-]{43}/)![0];

  await kit.getByText("Choose what w3gent.json allows").click();
  await kit.getByLabel("Watchable action").selectOption("get_stock");
  await kit.getByLabel("Feed address").fill(SHOP + "/api/stock.json");
  await kit.getByRole("button", { name: "Check feed" }).click();
  await kit.getByRole("checkbox", { name: "stock" }).check();
  await kit.getByRole("tab", { name: "w3gent.json" }).click();
  await expect(kit.getByTestId("kit-file")).toContainText('"feed_url"');
  await expect(kit.getByText("Valid. Publish it at /.well-known/w3gent.json.")).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), kit.getByRole("button", { name: "Download kit (.zip)" }).click()]);
  expect([...readFileSync(await download.path()).subarray(0, 4)]).toEqual([0x50, 0x4b, 3, 4]);

  const report = await page.request.post("/api/public/calls", { headers: { origin: SHOP, "content-type": "text/plain" }, data: JSON.stringify({ key, calls: [{ caller: "https://partner.example", action: "get_stock", effect: "read", outcome: "ok", ms_bucket: "<100", n: 5 }] }) });
  expect(report.status()).toBe(204);
  await page.unroute("**/analytics?days=30");
  await page.goto(`/app/s/${site.id}/callers`);
  await expect(page.getByTestId("callers-table")).toContainText("partner.example");
  await expect(page.getByTestId("callers-table")).toContainText("hook");
});

test("a w3gent.json W3GENT refuses can't be copied or downloaded", async ({ page }) => {
  const { site } = await addShop(page);
  await page.route("**/kit/validate", (r) => r.fulfill({ json: { ok: false, reason: "shape" } }));
  await page.goto(`/app/s/${site.id}/actions#developers`);
  const kit = await kitOf(page);
  await kit.getByRole("button", { name: "Make the kit" }).click();
  await kit.getByRole("tab", { name: "w3gent.json" }).click();
  await expect(kit.getByText(/^Not valid yet/)).toBeVisible();
  await expect(kit.getByRole("button", { name: "Copy" })).toBeDisabled();
  await expect(kit.getByRole("button", { name: "Download kit (.zip)" })).toBeDisabled();
});

const { defaultBrowserType: _browser, ...pixel7 } = devices["Pixel 7"];
void _browser;
test.describe("on a phone", () => {
  test.use(pixel7);
  test("the kit fits the screen", async ({ page }) => {
    const { site } = await addShop(page);
    await post(page.request, `/api/sites/${site.id}/kit`);
    await page.goto(`/app/s/${site.id}/actions#developers`);
    await expect((await kitOf(page)).getByTestId("kit-file")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test("a kit made before verifying gets its hook once the site is verified", async ({ page }) => {
  const { site } = await addShop(page);
  await post(page.request, `/api/sites/${site.id}/kit`);
  await verifyShop(page, site.id);
  await page.goto(`/app/s/${site.id}/actions#developers`);
  const kit = await kitOf(page);
  await kit.getByRole("button", { name: "Add the call hook" }).click();
  await expect(kit.getByRole("tab", { name: "bridge/w3gent-calls.js" })).toBeVisible();
});
