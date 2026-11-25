import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// Reuse in a real browser: shares of the fixture shop's capabilities, embedded on host pages on
// other origins (127.0.0.1:8803 is allowed for writes, :8804 is not).
const SHOP = "http://127.0.0.1:8802";
const SHOP_NET = SHOP + "/fixture_shop";
const HOST = "http://127.0.0.1:8803";
const OTHER = "http://127.0.0.1:8804";
const W3GENT = "http://localhost:3100";
const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object", properties, required, additionalProperties: false });
export const SHOP_CATALOG = [
  { name: "get_stock", description: "Live stock for one item.", effect: "read", availability: "bridge", inputSchema: obj({ sku: { type: "string", maxLength: 40, description: "Item SKU" } }, ["sku"]) },
  { name: "reserve_item", description: "Reserve one item, confirmed in the shop's own window.", effect: "irreversible", availability: "bridge", inputSchema: obj({ sku: { type: "string", maxLength: 40 }, quantity: { type: "integer", minimum: 1, maximum: 3 }, requested_from: { type: "string", maxLength: 200 } }, ["sku", "quantity"]) },
];
type Share = { id: string; token: string; status: string; counts: Record<string, number> };
const post = (page: Page, path: string, data: unknown = {}) => page.request.post(path, { data, headers: { origin: W3GENT } });

async function importShop(page: Page) {
  await page.request.get(SHOP + "/__reset");
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(SHOP_NET);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_shop")).toBeVisible();
  const site = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP_NET))).json()).sites[0];
  return site as { id: string };
}

async function shareOf(page: Page, action: string, embedOrigins: string[] | "*", args: Record<string, unknown>): Promise<Share> {
  const site = await importShop(page);
  const caps = await post(page, `/api/sites/${site.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG });
  expect(caps.status()).toBe(200);
  const cap = (await caps.json()).capabilities.find((c: { actionName: string }) => c.actionName === action);
  const r = await post(page, `/api/capabilities/${cap.id}/shares`, { embedOrigins, args });
  expect(r.status(), await r.text()).toBe(200);
  return (await r.json()).share;
}
const shares = async (page: Page): Promise<Share[]> => (await (await page.request.get("/api/shares")).json()).shares;
const embedIn = (page: Page) => page.frameLocator("#slot iframe");
const bridgeHits = async (page: Page) => ((await (await page.request.get(SHOP + "/__log")).json()) as { path: string }[]).filter((l) => l.path.startsWith("/bridge/")).length;

test("a read share embeds on another origin and shows the provider's live data", async ({ page }) => {
  const share = await shareOf(page, "get_stock", "*", { sku: "BAT-1" });
  await page.goto(`${HOST}/?token=${share.token}`);
  const embed = embedIn(page);
  await expect(embed.getByText("Live data from Fixture shop, read from its own site through W3GENT.")).toBeVisible({ timeout: 20_000 });
  await expect(embed.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible();
  await expect(embed.getByText("stock", { exact: true })).toBeVisible();
  await expect(embed.getByText("via W3GENT")).toBeVisible();
  await expect(page.locator("#statuses")).toContainText("loaded");
  // The same share opened full-page works too.
  await page.goto(`/embed/${share.token}`);
  await expect(page.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
});

test("a host that isn't allowed can't frame a write share", async ({ page }) => {
  const share = await shareOf(page, "reserve_item", [HOST], { sku: "BAT-1", quantity: 1 });
  await page.goto(`${HOST}/?token=${share.token}`);
  await expect(embedIn(page).getByRole("button", { name: "Continue at 127.0.0.1:8802" })).toBeVisible({ timeout: 20_000 });
  await page.goto(`${OTHER}/?token=${share.token}`);
  await page.waitForTimeout(2500);
  expect(await embedIn(page).getByText("Fixture shop").count()).toBe(0);
  expect(await embedIn(page).getByRole("button").count()).toBe(0);
});

test("pause, revoke and the provider withdrawing reuse stop the embed", async ({ page }) => {
  const share = await shareOf(page, "get_stock", "*", { sku: "BAT-1" });
  const open = async () => {
    await page.goto(`${HOST}/?token=${share.token}`);
    return embedIn(page);
  };
  expect((await post(page, `/api/shares/${share.id}/pause`)).status()).toBe(200);
  await expect((await open()).getByText("This capability link is paused.")).toBeVisible({ timeout: 20_000 });
  expect((await post(page, `/api/shares/${share.id}/resume`)).status()).toBe(200);
  await expect((await open()).getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  // The provider edits its own declaration: no reuse for get_stock any more.
  const decl = await (await page.request.get(SHOP + "/.well-known/w3gent.json")).json();
  decl.capabilities[0].reuse = "none";
  await page.request.put(SHOP + "/.well-known/w3gent.json", { data: JSON.stringify(decl) });
  const before = await bridgeHits(page);
  await expect((await open()).getByText("The provider no longer allows this capability to be reused here.")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#statuses")).toContainText("withdrawn");
  await page.waitForTimeout(1000);
  expect(await bridgeHits(page)).toBe(before);
  await page.request.get(SHOP + "/__reset");
  expect((await post(page, `/api/shares/${share.id}/revoke`)).status()).toBe(200);
  await expect((await open()).getByText("This capability link was revoked.")).toBeVisible({ timeout: 20_000 });
});

async function writeOnce(page: Page, context: BrowserContext, token: string, choice: "Confirm" | "Cancel") {
  await page.goto(`${HOST}/?token=${token}`);
  const button = embedIn(page).getByRole("button", { name: "Continue at 127.0.0.1:8802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  const popupPromise = context.waitForEvent("page");
  await button.click();
  const popup = await popupPromise;
  await expect(popup.getByText("Requested from 127.0.0.1:8803")).toBeVisible({ timeout: 20_000 });
  await expect(popup.getByText("Caller: localhost:3100")).toBeVisible();
  await popup.getByRole("button", { name: choice }).click();
}

test("a write opens the shop's own window with the host named; confirm shows the reference; cancel shows nothing", async ({ page, context }) => {
  const share = await shareOf(page, "reserve_item", [HOST], { sku: "BAT-1", quantity: 1 });
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  await writeOnce(page, context, share.token, "Confirm");
  await expect(embedIn(page).getByText("SHOP-0001")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#statuses")).toContainText("confirmed");
  await expect(page.locator("body")).not.toContainText("SHOP-0001");
  await writeOnce(page, context, share.token, "Cancel");
  await expect(embedIn(page).getByText("Cancelled. Nothing was done.")).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => (await shares(page)).find((s) => s.id === share.id)?.counts).toMatchObject({ writeOpened: 2, confirmed: 1, cancelled: 1 });
  // The framed embed has no workspace: it never asks for one and never stores an attempt.
  expect(seen.filter((u) => /\/api\/workspace\//.test(u))).toEqual([]);
  expect(seen.filter((u) => /\/api\/action-attempts/.test(u))).toEqual([]);
});

// Plan 5 Task 6: the same flows through the app.
test("a developer reads a site's capabilities and publishes, previews and revokes a share in the app", async ({ page }) => {
  await importShop(page);
  await page.goto("/app/capabilities");
  const section = page.getByTestId("capabilities-fixture_shop");
  await section.getByRole("button", { name: "Read capabilities" }).click();
  const consent = page.getByRole("dialog");
  if (await consent.isVisible().catch(() => false)) await consent.getByRole("button", { name: "Allow", exact: true }).click();
  const stock = section.getByTestId("capability-get_stock");
  await expect(stock).toContainText("Reusable: read, any site", { timeout: 20_000 });
  await expect(stock).toContainText("not verified");
  await expect(section.getByTestId("capability-reserve_item")).toContainText("Reusable: write, on http://127.0.0.1:8803");
  await expect(section).toContainText("Reuse declaration: declared");
  await stock.getByRole("button", { name: "Create a share" }).click();
  await expect(stock.getByLabel("Any site may embed it")).toBeChecked();
  await stock.getByRole("textbox").fill("BAT-1");
  await stock.getByRole("button", { name: "Publish share" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish", exact: true }).click();
  const card = page.getByTestId("share-card");
  await expect(card).toHaveCount(1);
  await expect(card.getByTestId("share-status")).toHaveText("Active");
  await card.getByText("Preview").click();
  await expect(card.frameLocator("iframe").getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  const link = await card.getByLabel("Share link").inputValue();
  const token = link.split("/embed/")[1];
  await page.goto(`${HOST}/?token=${token}`);
  await expect(embedIn(page).getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  await page.goto("/app/capabilities");
  await page.getByTestId("share-card").getByRole("button", { name: "Revoke…" }).click();
  await page.getByTestId("share-card").getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByTestId("share-status")).toHaveText("Revoked");
  await page.goto(`${HOST}/?token=${token}`);
  await expect(embedIn(page).getByText("This capability link was revoked.")).toBeVisible({ timeout: 20_000 });
});

test("a verified site owner pauses a share made by another workspace", async ({ page, browser }) => {
  const share = await shareOf(page, "get_stock", "*", { sku: "BAT-1" });
  const owner = await browser.newContext({ baseURL: W3GENT });
  const op = await owner.newPage();
  const site = await importShop(op);
  const code = (await (await post(op, `/api/sites/${site.id}/verify`)).json()).verification.code;
  await op.request.put(SHOP + "/.well-known/w3gent-verify.txt", { data: code + "\n" });
  expect((await (await post(op, `/api/sites/${site.id}/verify/check`)).json()).verification.status).toBe("verified");
  await op.goto(`/app/sites/${site.id}`);
  // The panel lists every workspace's shares of this site; this test's share is one of them.
  const panel = op.getByTestId("site-shares").locator(`[data-share-id="${share.id}"]`);
  await expect(panel).toHaveCount(1);
  await expect(op.getByTestId("site-shares").getByLabel("Share link")).toHaveCount(0);
  await panel.getByRole("button", { name: "Pause" }).click();
  await expect(panel.getByTestId("share-status")).toHaveText("Paused by the site's owner");
  expect((await shares(page)).find((s) => s.id === share.id)?.status).toBe("paused");
  expect((await post(page, `/api/shares/${share.id}/resume`)).status()).toBe(403);
  await page.goto(`${HOST}/?token=${share.token}`);
  await expect(embedIn(page).getByText("This capability link is paused.")).toBeVisible({ timeout: 20_000 });
  await owner.close();
});

// Plan 5 Task 7: W3GENT's agent drafts a share and publishes it only after the runtime's confirmation.
async function askAgent(page: Page, text: string) {
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill(text);
  await box.press("Enter");
}

test("the agent drafts a share and publishes it only after the runtime's confirmation", async ({ page }) => {
  const site = await importShop(page);
  expect((await post(page, `/api/sites/${site.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG })).status()).toBe(200);
  await page.goto("/app");
  await askAgent(page, "share-test: please share the stock read");
  const review = page.locator("dialog[open]");
  await expect(review).toContainText("publish_share", { timeout: 30_000 });
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText("The share was not published.", { timeout: 30_000 });
  expect(await shares(page)).toEqual([]);
  await askAgent(page, "share-test: please share the stock read again");
  await expect(review).toContainText("publish_share", { timeout: 30_000 });
  await review.getByRole("button", { name: "Confirm actions" }).click();
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText(/Published the share: http:\/\/localhost:3100\/embed\/[A-Za-z0-9_-]{43}/, { timeout: 30_000 });
  const made = await shares(page);
  expect(made.length).toBe(1);
  expect(made[0].status).toBe("active");
});

// Final review: an unknown outcome offers no second attempt, and the host can't be typed in.
test("a write whose window closes without an answer is unknown and can't be retried from the page", async ({ page, context }) => {
  const share = await shareOf(page, "reserve_item", [HOST], { sku: "BAT-1", quantity: 1 });
  await page.goto(`${HOST}/?token=${share.token}`);
  const embed = embedIn(page);
  const button = embed.getByRole("button", { name: "Continue at 127.0.0.1:8802" });
  await expect(button).toBeEnabled({ timeout: 20_000 });
  await expect(embed.getByText("requested_from")).toHaveCount(0);
  const popupPromise = context.waitForEvent("page");
  await button.click();
  const popup = await popupPromise;
  await expect(popup.getByText("Requested from 127.0.0.1:8803")).toBeVisible({ timeout: 20_000 });
  await popup.close();
  await expect(embed.getByText("We couldn't confirm the result. Don't retry; check with Fixture shop.")).toBeVisible({ timeout: 20_000 });
  await expect(button).toBeDisabled();
  await expect(page.locator("#statuses")).toContainText("unknown");
  await expect.poll(async () => (await shares(page)).find((s) => s.id === share.id)?.counts.unknown).toBe(1);
});
