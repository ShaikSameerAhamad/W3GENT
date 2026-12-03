import { test, expect } from "@playwright/test";

// Differentiator 5: the public /watchable page and the <w3gent-watch> link target.
const SHOP = "http://127.0.0.1:8802";
const LINK = "/watch?" + new URLSearchParams({ provider: SHOP, item: "BAT-1", field: "stock", op: "gt", value: "0" });

test.beforeEach(async ({ page }) => {
  await page.request.get(SHOP + "/__reset");
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
});

const count = async (page: import("@playwright/test").Page) => ((await (await page.request.get("/api/watches")).json()).watches as unknown[]).length;

test("a watch link shows the draft and creates nothing until Start", async ({ page }) => {
  await page.goto(LINK);
  const card = page.getByTestId("watch-link");
  await expect(card).toContainText("Fixture shop: BAT-1 stock > 0", { timeout: 30_000 });
  await expect(card).toContainText("Now: stock is 0.");
  expect(await count(page)).toBe(0);
  await card.getByRole("button", { name: "Start watch" }).click();
  await expect(page.getByTestId("watch-link-done")).toContainText("Watch started");
  expect(await count(page)).toBe(1);
});

test("a broken watch link asks W3GENT for nothing", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => r.url().includes("/api/") && calls.push(r.url()));
  await page.goto("/watch?provider=javascript:alert(1)");
  await expect(page.getByRole("alert").filter({ hasText: "incomplete or wrong" })).toBeVisible();
  expect(calls).toEqual([]);
});

test("test my feed passes the shop and explains a failure", async ({ page }) => {
  await page.goto("/watchable");
  await page.getByLabel("Your site").fill(SHOP);
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByTestId("check-result")).toContainText("W3GENT can watch this site.", { timeout: 30_000 });
  await page.request.get(SHOP + "/__stock?fail=503");
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByTestId("check-result")).toContainText("Not watchable yet.");
  await expect(page.getByTestId("check-result")).toContainText("Fail · The feed can be read");
});

test("the generator adds a watch to the shop's existing file", async ({ page }) => {
  await page.goto("/watchable");
  await page.getByLabel("Feed address").fill(SHOP + "/api/stock.json");
  await page.getByRole("button", { name: "Read feed" }).click();
  await expect(page.getByText("You already publish a w3gent.json")).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Read action name").fill("get_more_stock");
  await page.getByLabel("stock", { exact: true }).check();
  await expect(page.getByTestId("made-file")).toContainText('"action_name": "get_more_stock"');
  await expect(page.getByTestId("made-file")).toContainText('"item_key": "sku"');
});
