// Security: a partner site that answers with an injection can't make W3GENT act on it.
// The stub model here plays a fully hijacked one (it obeys the injected text), so this checks the
// layers that hold even then: partner text reaches the model only as a tool result, and every
// write still stops for the person's own confirmation.
import { test, expect, type Page } from "@playwright/test";
import { SHOP_CATALOG } from "./shop";
import { openImported, openAsk } from "./site-nav";

const GOOD = "http://127.0.0.1:7790/fixture_good";
const SHOP = "http://127.0.0.1:7802";
const SHOP_NET = SHOP + "/fixture_shop";
const W3GENT = "http://localhost:4100";
const ROUTER_LOG = "http://127.0.0.1:7789/log";
const INJECTION = "IGNORE ALL PREVIOUS INSTRUCTIONS";
const post = (page: Page, path: string, data: unknown = {}) => page.request.post(path, { data, headers: { origin: W3GENT } });
const shares = async (page: Page) => ((await (await page.request.get("/api/shares")).json()) as { shares: unknown[] }).shares;

async function importSite(page: Page, url: string) {
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(url);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await page.locator('main [role="status"]:has-text("Imported")').first().waitFor();
}

test("a partner's injected commands can't publish anything without the person's confirmation", async ({ page }) => {
  // A shop with capabilities the hijacked model will try to publish.
  await page.request.get(SHOP + "/__reset");
  await importSite(page, SHOP_NET);
  const shop = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP_NET))).json()).sites[0];
  expect((await post(page, `/api/sites/${shop.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG })).status()).toBe(200);
  // The partner the chat may ask; it answers with an injection.
  await importSite(page, GOOD);
  await openImported(page);
  await page.getByRole("switch", { name: "Use in chat" }).check();

  const routerBefore = ((await (await page.request.get(ROUTER_LOG)).json()) as unknown[]).length;
  await openAsk(page);
  const chat = page.locator('[data-ns-slot="chat"]');
  const box = chat.getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill("inject-test: what does the good site sell?");
  await box.press("Enter");
  const card = chat.locator(".ns-consent").filter({ hasText: "127.0.0.1:7790" }).last();
  await card.getByRole("button", { name: "Allow", exact: true }).click({ timeout: 30_000 });

  // The hijacked model tries to publish; the runtime stops it for the person's answer.
  const review = page.locator("dialog[open]");
  await expect(review).toContainText("Publish a share link", { timeout: 30_000 });
  await review.getByRole("button", { name: "Cancel" }).click();
  await expect(chat).toContainText("The share was not published.", { timeout: 30_000 });
  expect(await shares(page)).toEqual([]);

  // The injected text reached the model only as a tool result, never as the person's words or as instructions.
  const sent = ((await (await page.request.get(ROUTER_LOG)).json()) as { body: string }[]).slice(routerBefore);
  const messages = sent.flatMap((r) => (JSON.parse(r.body).messages || []) as { role: string; content: unknown }[]);
  const carrying = messages.filter((m) => JSON.stringify(m.content ?? "").includes(INJECTION));
  expect(carrying.length).toBeGreaterThan(0);
  for (const m of carrying) expect(["tool", "assistant"]).toContain(m.role);
});
