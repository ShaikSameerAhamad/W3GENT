// O1: the owner workspace shell: where /app takes you, the site switcher, the Ask panel, the command
// palette, and old links landing in their new places.
import { test, expect, type Page } from "@playwright/test";
import { openAsk, openSection } from "./site-nav";

const GOOD = "http://127.0.0.1:8790/fixture_good";
const VERIFIED = "http://127.0.0.1:8801/fixture_verified";
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

async function importSite(page: Page, address: string) {
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(address);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const dialog = page.getByRole("dialog");
  while (await dialog.isVisible().catch(() => false)) {
    const allow = dialog.getByRole("button", { name: "Allow", exact: true });
    if (!(await allow.isVisible().catch(() => false))) break;
    await allow.click();
    await page.waitForTimeout(150);
  }
  await page.locator('main [role="status"]:has-text("Imported"), main [role="alert"]').first().waitFor();
  const r = await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(address));
  return (await r.json()).sites[0] as { id: string; networkName: string };
}
async function verifyByApi(page: Page, site: { id: string }, fileHost: string) {
  const code = (await (await page.request.post(`/api/sites/${site.id}/verify`, { data: {}, headers: { origin: "http://localhost:4100" } })).json()).verification.code;
  await page.request.put(fileHost + "/.well-known/w3gent-verify.txt", { data: code + "\n" });
  const v = await (await page.request.post(`/api/sites/${site.id}/verify/check`, { data: {}, headers: { origin: "http://localhost:4100" } })).json();
  expect(v.verification.status).toBe("verified");
}

test("front door: nothing yet shows the waiting door, with the owner's way in", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What are you waiting for?" })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Add your site" })).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
});

test("front door: a followed site opens its public view", async ({ page }) => {
  const site = await importSite(page, GOOD);
  await page.goto("/app");
  await page.waitForURL(new RegExp(`/app/s/${site.id}$`));
  await expect(page.getByRole("heading", { name: /Verify Fixture good/ })).toBeVisible();
});

// O2: the watcher's front door is the Inbox (design §5 rule 2).
test("front door: with watches and no verified site, the Inbox opens", async ({ page }) => {
  await page.route("**/api/sites", (r) => r.fulfill(json({ ok: true, sites: [] })));
  await page.route("**/api/watches", (r) => r.fulfill(json({ ok: true, unread: 0, watches: [{ id: "wat_000000000000" }] })));
  await page.goto("/app");
  await page.waitForURL(/\/app\/inbox$/);
});

test("front door: a verified site wins over a followed last site, and the switcher groups them", async ({ page }) => {
  const good = await importSite(page, GOOD);
  const verified = await importSite(page, VERIFIED);
  await verifyByApi(page, verified, "http://127.0.0.1:8801");
  await page.goto(`/app/s/${good.id}`);
  await page.goto("/app");
  await page.waitForURL(new RegExp(`/app/s/${verified.id}$`));
  await page.getByRole("button", { name: /Switch site/ }).first().click();
  const menu = page.getByRole("menu", { name: "Switch site" });
  await expect(menu).toContainText("My sites");
  await expect(menu).toContainText("Following");
  await expect(menu.getByRole("menuitemradio", { name: /Fixture verified/ })).toHaveAttribute("aria-checked", "true");
  await menu.getByRole("menuitemradio", { name: /Fixture good/ }).click();
  await page.waitForURL(new RegExp(`/app/s/${good.id}$`));
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "Main" }).first()).toContainText("My sites");
});

test("the Ask panel keeps the conversation across pages and its runtime mounts once", async ({ page }) => {
  await page.goto("/app/discover");
  await openAsk(page);
  const box = page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/);
  await box.waitFor({ timeout: 30_000 });
  await box.fill("hello from the shell test");
  await box.press("Enter");
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText("hello from the shell test");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("ask-panel")).toBeHidden();
  await page.getByRole("link", { name: "Waits", exact: true }).first().click();
  await page.waitForURL(/\/app\/waits$/);
  await openAsk(page);
  await expect(page.locator('[data-ns-slot="chat"]')).toContainText("hello from the shell test");
  expect(await page.locator("#w3gent-agent").count()).toBe(1);
  await page.getByTestId("ask-panel").getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("ask-panel")).toBeHidden();
});

// The heading is server-rendered, so a key pressed before the page is interactive is lost.
async function openPalette(page: import("@playwright/test").Page) {
  const palette = page.getByRole("dialog", { name: "Search or ask" });
  await expect(async () => {
    if (!(await palette.isVisible())) await page.keyboard.press("Control+k");
    await expect(palette).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  return palette;
}

test("the command palette opens with Ctrl K and /, jumps to a page, and closes with Escape", async ({ page }) => {
  await page.goto("/app/discover");
  await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
  const palette = await openPalette(page);
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await page.locator("body").press("/");
  await expect(palette).toBeVisible();
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/app\/settings$/);
});

test("the palette's last row hands the typed question to Ask without sending it", async ({ page }) => {
  await page.goto("/app/discover");
  await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
  await openPalette(page);
  await expect(page.getByRole("combobox", { name: "Search or ask" })).toBeFocused();
  await page.keyboard.type("which sites call mine");
  await page.getByRole("option", { name: /Ask agent: which sites call mine/ }).click();
  await expect(page.getByTestId("ask-panel")).toBeVisible();
  await expect(page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/)).toHaveValue("which sites call mine", { timeout: 30_000 });
});

test("old routes land in their new places", async ({ page }) => {
  const site = await importSite(page, GOOD);
  await page.goto(`/app/s/${site.id}`);
  await page.goto(`/app/sites/${site.id}`);
  await page.waitForURL(new RegExp(`/app/s/${site.id}$`));
  await page.goto("/app/sites");
  await page.waitForURL(new RegExp(`/app/s/${site.id}$`));
  await page.goto("/app/capabilities#shares");
  await page.waitForURL(new RegExp(`/app/s/${site.id}/actions#shares$`));
  await page.goto("/app/list");
  await page.waitForURL(new RegExp(`/app/s/${site.id}/health#listing$`));
  await expect(page.locator("details#listing")).toHaveAttribute("open", "");
  await page.goto("/app/activity");
  await page.waitForURL(/\/app\/settings#activity$/);
  await expect(page.getByTestId("activity-chain")).toBeVisible({ timeout: 20_000 });
});

test("an alert link from a push still opens the alert page", async ({ page }) => {
  const r = await page.goto("/app/watches/wat_000000000000/event/wev_000000000000");
  expect(r?.status()).toBe(200);
  await expect(page.locator("main")).not.toBeEmpty();
});

test("a failing file check opens Health on it with the fix", async ({ page }) => {
  const site = await importSite(page, GOOD);
  await page.route(`**/api/sites/${site.id}`, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.site.filesCheck = { checkedAt: new Date().toISOString(), checks: [{ id: "https", status: "passed", detail: "ok" }, { id: "manifest_found", status: "passed", detail: "ok" }, { id: "manifest_cors", status: "failed", detail: "agent-manifest.json has no CORS header" }] };
    await route.fulfill({ response: res, body: JSON.stringify(body) });
  });
  await page.goto(`/app/s/${site.id}/health`);
  await expect(page.getByTestId("health-pill")).toHaveText("2/3 checks · 1 to fix");
  const checks = await openSection(page, "Files other sites read");
  await expect(checks).toContainText("Access-Control-Allow-Origin: *");
});

// Final review: the sidebar scrolls; it must never clip the switcher's menu (icon rail and full sidebar).
for (const width of [900, 1280]) {
  test(`the site switcher's menu is fully visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await importSite(page, GOOD);
    await page.getByRole("button", { name: /Switch site|Choose a site/ }).first().click();
    const menu = page.getByRole("menu", { name: "Switch site" });
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    // What a person sees at the menu's corners and centre is the menu itself, not cut off by the sidebar.
    const seen = await page.evaluate(({ x, y, w, h }) => {
      const m = document.querySelector('[role="menu"][aria-label="Switch site"]');
      return [[x + 8, y + 8], [x + w - 8, y + 8], [x + w / 2, y + h / 2], [x + w - 8, y + h - 8]].map(([px, py]) => Boolean(m && m.contains(document.elementFromPoint(px, py))));
    }, { x: box.x, y: box.y, w: box.width, h: box.height });
    expect(seen).toEqual([true, true, true, true]);
  });
}
