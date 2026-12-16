import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// Plan 7: another agentic site (the fixture "repairs", 127.0.0.1:7806) calls W3GENT's network,
// whose watch specialist starts a watch in W3GENT's own window. "repairs_other" (7807) is the same
// caller on an origin W3GENT doesn't list for start_watch.
const SHOP = "http://127.0.0.1:7802";
const REPAIRS = "http://127.0.0.1:7806";
const OTHER = "http://127.0.0.1:7807";

async function ask(page: Page, text: string) {
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill(text);
  await box.press("Enter");
}

// Ask on the caller's page, allow W3GENT on the consent card, open W3GENT's window.
async function openWindow(page: Page, context: BrowserContext, origin = REPAIRS) {
  await page.goto(origin + "/");
  await ask(page, "called-by: tell me when BAT-1 is back");
  const chat = page.locator('[data-ns-slot="chat"]');
  const card = chat.locator(".ns-consent").filter({ hasText: "localhost:4100" }).last();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  const open = chat.getByRole("button", { name: "Open W3GENT" });
  await expect(open).toBeVisible({ timeout: 30_000 });
  const popupPromise = context.waitForEvent("page");
  await open.click();
  const popup = await popupPromise;
  await expect(popup.getByTestId("start-watch")).toBeVisible({ timeout: 30_000 });
  return { chat, popup };
}

const watches = async (page: Page) => (await (await page.request.get("/api/watches")).json()).watches as Array<{ id: string; requestedBy: string | null; describe: { title: string } }>;

test.beforeEach(async ({ page }) => {
  await page.request.get(SHOP + "/__reset");
  await page.request.get(SHOP + "/__stock?n=0&rev=1");
});

test("another site's agent starts a W3GENT watch in W3GENT's window", async ({ page, context }) => {
  const logBefore = ((await (await page.request.get("http://127.0.0.1:7789/log")).json()) as unknown[]).length;
  const { chat, popup } = await openWindow(page, context);
  await expect(popup.getByTestId("start-watch")).toContainText("The assistant on 127.0.0.1:7806 asked W3GENT to watch this for you.");
  await expect(popup.getByTestId("start-watch")).toContainText("Fixture shop: BAT-1 stock > 0");
  await expect(popup.getByTestId("start-watch")).toContainText("Now: stock is 0");
  await popup.getByRole("button", { name: "Start watch" }).click();
  await expect(popup.getByTestId("start-watch-done")).toContainText("Watch started");
  await popup.getByRole("button", { name: "Close" }).click();
  await expect(chat).toContainText(/W3GENT is watching Fixture shop: BAT-1 stock > 0, every minute\..*\(wat_[0-9a-f]{12}\)/, { timeout: 30_000 });
  await expect(chat).not.toContainText("stock.json");
  // W3GENT's own app, in the same browser, has the watch with who asked.
  const w = await watches(page);
  expect(w.length).toBe(1);
  expect(w[0].requestedBy).toBe("127.0.0.1:7806");
  await page.goto(`/app/waits/${w[0].id}`);
  await expect(page.getByText("Started from 127.0.0.1:7806")).toBeVisible();
  // Nothing of the visitor's W3GENT workspace reached the caller's model.
  const log = ((await (await page.request.get("http://127.0.0.1:7789/log")).json()) as Array<{ headers: Record<string, string>; body: string }>).slice(logBefore);
  const sent = JSON.stringify(log);
  for (const leak of ["w3g_ws", "ws_", "psb_", "x-workspace-secret", "stock.json"]) expect(sent.includes(leak), leak).toBe(false);
});

test("asking twice gives one watch", async ({ page, context }) => {
  for (const expected of ["Watch started", "You already watch this."]) {
    const { chat, popup } = await openWindow(page, context);
    await popup.getByRole("button", { name: "Start watch" }).click();
    await expect(popup.getByTestId("start-watch-done")).toContainText(expected);
    await popup.getByRole("button", { name: "Close" }).click();
    await expect(chat).toContainText(/\(wat_[0-9a-f]{12}\)/, { timeout: 30_000 });
  }
  expect((await watches(page)).length).toBe(1);
});

test("Cancel starts nothing", async ({ page, context }) => {
  const { chat, popup } = await openWindow(page, context);
  await popup.getByRole("button", { name: "Cancel" }).click();
  await expect(chat).toContainText("No watch was started: The visitor cancelled in W3GENT's window.", { timeout: 30_000 });
  expect(await watches(page)).toEqual([]);
});

test("a page that isn't an allowed caller isn't offered start_watch", async ({ page }) => {
  await page.goto(OTHER + "/");
  await ask(page, "called-by: tell me when BAT-1 is back");
  const chat = page.locator('[data-ns-slot="chat"]');
  const card = chat.locator(".ns-consent").filter({ hasText: "localhost:4100" }).last();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(chat).toContainText("W3GENT can't start a watch from this site.", { timeout: 30_000 });
  await expect(chat.getByRole("button", { name: "Open W3GENT" })).toHaveCount(0);
  // This browser never opened W3GENT's window, so it has no W3GENT workspace, let alone a watch.
  const r = await page.request.get("/api/watches");
  expect(r.status() === 401 || ((await r.json()).watches ?? []).length === 0).toBe(true);
});

test("a provider that declares nothing watchable is refused in W3GENT's own window", async ({ page, context }) => {
  // The shop's declaration without its watch block.
  const decl = await (await page.request.get(SHOP + "/agent-manifest.json")).json();
  delete decl.w3gent.capabilities[0].watch;
  await page.request.put(SHOP + "/.well-known/w3gent.json", { data: JSON.stringify(decl.w3gent) });
  await page.goto(REPAIRS + "/");
  await ask(page, "called-by: tell me when BAT-1 is back");
  const chat = page.locator('[data-ns-slot="chat"]');
  const card = chat.locator(".ns-consent").filter({ hasText: "localhost:4100" }).last();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  const open = chat.getByRole("button", { name: "Open W3GENT" });
  await expect(open).toBeVisible({ timeout: 30_000 });
  const popupPromise = context.waitForEvent("page");
  await open.click();
  const popup = await popupPromise;
  const reason = popup.getByTestId("start-watch-reason");
  await expect(reason).toContainText("This site doesn't declare any feed that can be watched.", { timeout: 30_000 });
  await popup.getByRole("button", { name: "Close" }).click();
  await expect(chat).toContainText("No watch was started: This site doesn't declare any feed that can be watched.", { timeout: 30_000 });
});

test("ticked, the watch tells the caller and the watcher can stop it", async ({ page, context }) => {
  const { chat, popup } = await openWindow(page, context);
  const tick = popup.getByRole("checkbox", { name: "Also tell 127.0.0.1:7806 when it happens" });
  await expect(tick).not.toBeChecked();
  await tick.check();
  await popup.getByRole("button", { name: "Start watch" }).click();
  await popup.getByRole("button", { name: "Close" }).click();
  await expect(chat).toContainText(/\(wat_[0-9a-f]{12}\)/, { timeout: 30_000 });
  await page.goto(`/app/waits/${(await watches(page))[0].id}`);
  await expect(page.getByText("127.0.0.1:7806 is told when this fires")).toBeVisible();
  await page.getByRole("button", { name: "Stop telling 127.0.0.1:7806" }).click();
  await expect(page.getByText("is told when this fires")).toHaveCount(0);
});
