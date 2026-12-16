import { test, expect, type APIRequestContext } from "@playwright/test";
import { receiver, decrypt } from "./push";

// Open 3: a watch on a WooCommerce shop that published no W3GENT file (fixture on 127.0.0.1:7809),
// from pasting the product page to the alert that sends the visitor to the shop's own page.
const WOO = "http://127.0.0.1:7809";
const PAGE = WOO + "/product/mug/";
const W3GENT = "http://localhost:4100";
const PUSH = "http://127.0.0.1:7805";
const CRON = "http://127.0.0.1:7788/__scheduled?cron=*+*+*+*+*";
type Push = { path: string; body: string };
const pushesOf = async (req: APIRequestContext): Promise<Push[]> => (await req.get(PUSH + "/__pushes")).json();
// Makes the watch due now (resume sets due_at) and runs the every-minute Cron Trigger.
async function runCron(req: APIRequestContext, watchId: string) {
  await req.post(`/api/watches/${watchId}/pause`, { headers: { origin: W3GENT } });
  await req.post(`/api/watches/${watchId}/resume`, { headers: { origin: W3GENT } });
  expect((await req.get(CRON)).status()).toBe(200);
}

test("a shopper watches a price on a shop that declared nothing, and the alert sends them to the shop's page", async ({ page }) => {
  await page.request.get(WOO + "/__woo?price=1500&stock=1");
  await page.request.get(PUSH + "/__pushes?reset=1");
  await page.goto("/app/waits"); // makes this browser's workspace
  await expect(page.getByText("No waits yet.")).toBeVisible();
  const r = receiver();
  const sub = await page.request.post("/api/push/subscriptions", { data: { endpoint: `${PUSH}/push/${Date.now()}`, keys: r.keys }, headers: { origin: W3GENT } });
  expect(sub.status(), await sub.text()).toBe(200);

  // New wait's one box finds the WooCommerce product and opens the shop form with it filled in.
  await page.goto("/app/waits/new");
  await page.getByLabel("Product or site").fill(PAGE);
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByTestId("source-line")).toContainText("WooCommerce product found", { timeout: 20_000 });
  const composer = page.getByTestId("shop-watch-composer");
  await expect(composer.getByLabel("Product page address")).toHaveValue(PAGE);
  await composer.getByLabel("Comparison").selectOption("lte");
  await composer.getByLabel("Price to watch for").fill("12");
  await composer.getByRole("button", { name: "Preview" }).click();
  const draft = composer.getByTestId("shop-watch-draft");
  await expect(draft).toContainText("Enamel Camp Mug & Lid", { timeout: 20_000 });
  await expect(draft.getByTestId("shop-label")).toHaveText("Not declared by this shop");
  await expect(draft.getByTestId("shop-watch-now")).toHaveText("Now: USD 15.00");
  await expect(draft.getByTestId("watch-true-now")).toContainText("price at or below USD 12.00");
  await expect(draft).toContainText("No receipt: you finish on the shop's page.");
  await expect(draft.getByRole("link", { name: "Enamel Camp Mug & Lid" })).toHaveAttribute("href", PAGE);
  await composer.getByRole("button", { name: "Start watching" }).click();

  await expect(page).toHaveURL(/\/app\/waits\/wat_[0-9a-f]{12}$/, { timeout: 20_000 });
  const card = page.getByTestId("watch-card");
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId("watch-status")).toHaveText("Active");
  await expect(card.getByTestId("shop-label")).toHaveText("Not declared by this shop");
  await expect(card.getByTestId("watch-last-value")).toHaveText("USD 15.00 (not true)");
  await expect(card.getByRole("link", { name: "Product page" })).toHaveAttribute("href", PAGE);
  const watch = ((await (await page.request.get("/api/watches")).json()).watches as { id: string; source: string }[]).find((w) => w.source === "woocommerce")!;

  // The same price seen again: no alert. Then the shop drops it to 11.99.
  await runCron(page.request, watch.id);
  await new Promise((res) => setTimeout(res, 2000));
  expect((await pushesOf(page.request)).length).toBe(0);
  await page.request.get(WOO + "/__woo?price=1199");
  await runCron(page.request, watch.id);
  await expect.poll(async () => (await pushesOf(page.request)).length, { timeout: 20_000 }).toBe(1);
  const payload = decrypt((await pushesOf(page.request))[0].body, r);
  expect(payload.body).toMatch(/^Price is now USD 11\.99 \(seen \d\d:\d\d UTC\)\. Not declared by this shop\. No receipt: you finish on the shop's page\.$/);
  expect(payload.url).toMatch(new RegExp(`^/app/waits/${watch.id}/alert/wev_[0-9a-f]{12}$`));

  // The alert: the new value, the label, no recheck or action, and the shop's own page.
  await page.goto(payload.url);
  await expect(page.getByTestId("alert-evidence")).toContainText("Price at or below USD 12.00: it became USD 11.99", { timeout: 20_000 });
  await expect(page.getByTestId("shop-label")).toHaveText("Not declared by this shop");
  await expect(page.getByTestId("shop-receipt")).toHaveText("No receipt: you finish on the shop's page.");
  await expect(page.getByTestId("shop-open")).toHaveText("Open on 127.0.0.1:7809");
  await expect(page.getByTestId("shop-open")).toHaveAttribute("href", PAGE);
  await expect(page.getByTestId("alert-recheck")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Continue at/ })).toHaveCount(0);

  // The watch's own page lists the alert in the same words, with no feed codes or update times.
  await page.goto(`/app/waits/${watch.id}`);
  await expect(page.getByTestId("watch-event")).toContainText("The price became USD 11.99", { timeout: 20_000 });
  await expect(page.getByTestId("watch-event")).not.toContainText("Provider's update time");
  await expect(page.locator("body")).not.toContainText(/in_stock|<=/);
});

test("a product address W3GENT can't use says why and starts nothing", async ({ page }) => {
  await page.goto("/app/waits/new?url=" + encodeURIComponent(WOO + "/product/mug/"));
  const composer = page.getByTestId("shop-watch-composer");
  await composer.getByLabel("Product page address").fill(WOO + "/product/no-such-mug/");
  await composer.getByLabel("Price to watch for").fill("10");
  await composer.getByRole("button", { name: "Preview" }).click();
  await expect(composer.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await expect(composer.getByTestId("shop-watch-draft")).toHaveCount(0);
  await composer.getByLabel("Product page address").fill(WOO + "/about/");
  await composer.getByRole("button", { name: "Preview" }).click();
  await expect(composer.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  expect(((await (await page.request.get("/api/watches")).json()).watches as unknown[]).length).toBe(0);
});

test("New wait says plainly when a product page is neither a W3GENT site nor a WooCommerce product", async ({ page }) => {
  await page.goto("/app/waits/new");
  await page.getByLabel("Product or site").fill(WOO + "/about/");
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "isn't a WooCommerce product page" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("shop-watch-composer")).toHaveCount(0);
});
