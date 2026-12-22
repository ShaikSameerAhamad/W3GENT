// New wait in a real browser, on the fixture shop: a new visitor gets from the first
// screen to a receipt, with the Worker's real Cron Trigger and the shop's own window.
import { test, expect, type Page } from "@playwright/test";

const SHOP = "http://127.0.0.1:7802";
const CRON = "http://127.0.0.1:7788/__scheduled?cron=*+*+*+*+*";

test.beforeEach(async ({ page }) => {
  await page.request.get(SHOP + "/__reset");
});

const noSidewaysScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const allowIfAsked = async (page: Page, until: ReturnType<Page["getByTestId"]>) => {
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  await expect(allow.or(until).first()).toBeVisible({ timeout: 40_000 });
  if (await allow.isVisible()) await allow.click();
  await expect(until).toBeVisible({ timeout: 40_000 });
};

test("a new visitor goes from the first screen to a receipt", async ({ page, context }) => {
  await page.goto("/app/waits/new");
  await expect(page.getByRole("heading", { name: "New wait" })).toBeVisible();
  await page.getByTestId("try-part").filter({ visible: true }).click();
  await expect(page.getByTestId("source-line")).toContainText("publishes live stock · checked every minute");
  await allowIfAsked(page, page.getByTestId("wait-now"));
  await expect(page.getByTestId("wait-now")).toContainText("0");
  await page.getByRole("button", { name: "Start waiting" }).click();
  const waiting = page.getByTestId("wait-waiting");
  await expect(waiting).toContainText("Waiting for you", { timeout: 30_000 });
  await expect(waiting.getByTestId("wait-last-value")).toContainText("0 in stock");

  // No restock button: only the shop's own admin changes its stock.
  await expect(page.getByRole("button", { name: /restock/i })).toHaveCount(0);
  expect((await page.request.get(SHOP + "/__admin-restock")).status()).toBe(200);
  // Stands in for the next one-minute check: make the wait due now (resume sets due_at), then run the Cron.
  const watchId = new URL(page.url()).pathname.split("/").pop();
  await page.request.post(`/api/watches/${watchId}/pause`, { headers: { origin: new URL(page.url()).origin } });
  await page.request.post(`/api/watches/${watchId}/resume`, { headers: { origin: new URL(page.url()).origin } });
  expect((await page.request.get(CRON)).status()).toBe(200);
  // The page changes by itself: no reload, no notification.
  const alert = page.getByTestId("wait-alert");
  await allowIfAsked(page, alert.getByRole("button", { name: "Reserve on Fixture shop" }));
  const reserve = alert.getByRole("button", { name: "Reserve on Fixture shop" });
  await expect(reserve).toBeEnabled({ timeout: 30_000 });
  await expect(alert.getByRole("textbox")).toHaveCount(0);
  const popupPromise = context.waitForEvent("page");
  await reserve.click();
  const popup = await popupPromise;
  await popup.getByRole("button", { name: "Confirm" }).click();
  const done = page.getByTestId("wait-done");
  await expect(done).toContainText("We did the waiting.", { timeout: 20_000 });
  await expect(done).toContainText("SHOP-0001");
  await page.reload();
  await expect(page.getByTestId("wait-done")).toContainText("SHOP-0001", { timeout: 20_000 });
});

test("on a phone nothing scrolls sideways, and a site with no shared data is said plainly", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/waits/new");
  await expect(page.getByTestId("try-part").filter({ visible: true })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByLabel("Product or site").fill("http://127.0.0.1:7790");
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "doesn't publish data we can watch yet" })).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("try-part").filter({ visible: true }).click();
  await allowIfAsked(page, page.getByTestId("wait-now"));
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Start waiting" }).click();
  await expect(page.getByTestId("wait-waiting")).toBeVisible({ timeout: 30_000 });
  await noSidewaysScroll(page);
  // Choosing the same thing again reopens that wait instead of making a second one.
  await page.goto("/app/waits/new?pick=part");
  await allowIfAsked(page, page.getByTestId("wait-now"));
  await page.getByRole("button", { name: "Continue waiting" }).click();
  await expect(page.getByTestId("wait-waiting")).toBeVisible({ timeout: 30_000 });
  expect(((await (await page.request.get("/api/watches")).json()).watches as unknown[]).length).toBe(1);
});

test("the item and its value show before W3GENT has finished setting up", async ({ page }) => {
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  // Hold the server's saving of the site: the screen must not wait for it.
  await page.route("**/api/sites", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  await page.goto("/app/waits/new?pick=part");
  await allowIfAsked(page, page.getByTestId("wait-now"));
  await expect(page.getByTestId("wait-now")).toContainText("0");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Starting waits for the setup, says so, then carries on by itself.
  await page.getByRole("button", { name: "Start waiting" }).click();
  await expect(page.getByRole("button", { name: "Setting up…" })).toBeDisabled();
  release();
  await expect(page.getByTestId("wait-waiting")).toBeVisible({ timeout: 40_000 });
});

test("saying no to the consent card sends nothing and says so", async ({ page }) => {
  await page.goto("/app/waits/new?pick=part");
  await page.getByRole("dialog").getByRole("button", { name: "Don't allow" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nothing was sent" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("a pasted site address says what it publishes, and opens a sentence for it", async ({ page }) => {
  await page.goto("/app/waits/new");
  await page.getByLabel("Product or site").fill(SHOP);
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByTestId("source-line")).toContainText("publishes live stock · checked every minute", { timeout: 30_000 });
  await expect(page).toHaveURL(/\/app\/waits\/new\?site=/);
  await allowIfAsked(page, page.getByTestId("watch-composer"));
});

test("not an address is said plainly, with nothing sent", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => (r.url().includes("/api/public/watchable") ? calls.push(r.url()) : null));
  await page.goto("/app/waits/new");
  await page.getByLabel("Product or site").fill("not an address");
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "doesn't look like a site address" })).toBeVisible();
  expect(calls).toHaveLength(0);
});

test("the Try chips are the real example items, and the pair chip opens the two-site wait", async ({ page }) => {
  await page.goto("/app/waits/new");
  await expect(page.getByRole("group", { name: "Try" }).getByRole("button")).toHaveText([/.+/, /repair slot$/, "Part and slot together"]);
  await page.getByTestId("try-pair").filter({ visible: true }).click();
  await expect(page).toHaveURL(/pair=1/);
  await expect(page.getByTestId("source-line")).toContainText("Two sites, one alert · checked as often as both sites allow");
  // Each site is asked about before W3GENT contacts it. (The test's second example site is a caller
  // fixture that shares no actions, so the wait stops there and says why; the Worker tests cover pairs.)
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("127.0.0.1:7802", { timeout: 40_000 });
  const allow = dialog.getByRole("button", { name: "Allow", exact: true });
  const stopped = page.getByRole("alert").filter({ hasText: "shares no actions" });
  for (let i = 0; i < 8 && !(await stopped.isVisible()); i++) {
    await expect(allow.or(stopped).first()).toBeVisible({ timeout: 40_000 });
    if (await allow.isVisible()) await allow.click();
  }
  await expect(stopped).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
