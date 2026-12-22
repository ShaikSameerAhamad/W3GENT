// SaaS refine Task 9: one sidebar on every page, My sites with its switcher, the new top bar, mobile.
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const GOOD = "http://127.0.0.1:7790/fixture_good";
const VERIFIED = "http://127.0.0.1:7801/fixture_verified";
const W3 = "http://localhost:4100";
const EXAMPLE = JSON.parse(readFileSync(new URL("../tests/fixtures/public-dashboard.json", import.meta.url), "utf8"));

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
  return (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(address))).json()).sites[0] as { id: string };
}
async function verifyByApi(page: Page, id: string, fileHost: string) {
  const code = (await (await page.request.post(`/api/sites/${id}/verify`, { data: {}, headers: { origin: W3 } })).json()).verification.code;
  await page.request.put(fileHost + "/.well-known/w3gent-verify.txt", { data: code + "\n" });
  await page.request.post(`/api/sites/${id}/verify/check`, { data: {}, headers: { origin: W3 } });
}
const example = (page: Page, on = true) =>
  page.route("**/api/example", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(on ? { ok: true, example: { name: EXAMPLE.site.name, origin: EXAMPLE.site.origin, description: "", health: "healthy", checks: [], checkedAt: null, verified: true, listed: true, analytics: EXAMPLE.analytics } } : { ok: false }) }));

const sidebar = (page: Page) => page.getByRole("complementary", { name: "W3GENT" });
const navNames = async (page: Page) => (await sidebar(page).getByRole("link").allInnerTexts()).map((t) => t.trim()).filter(Boolean);

test("a new workspace: the fixed sidebar, with VoltParts as the read-only example", async ({ page }) => {
  await example(page);
  await page.goto("/app/inbox");
  const s = sidebar(page);
  await expect(s.getByText("Example · read-only")).toBeVisible();
  expect(await navNames(page)).toEqual(expect.arrayContaining(["Dashboard", "Inbox", "Waits", "Receipts", "Discover", "Guided tour", "Overview", "Who's waiting", "Health", "Help & docs", "Settings"]));
  await expect(s.getByRole("link", { name: "Actions & kit" })).toHaveCount(0);
  await expect(s.getByRole("link", { name: "Compare", exact: true })).toHaveCount(0);
  await expect(s.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/app/example");
  await expect(s.getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
  await expect(s.locator('[aria-current="page"]')).toHaveCount(1);
  const logo = page.getByRole("img", { name: "W3GENT" }).first();
  await expect(logo).toHaveAttribute("src", /horizontal-colour-on-dark\.svg$/);
  expect((await logo.boundingBox())!.height).toBeCloseTo(22, 0);
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toHaveCount(0);
});

test("no example configured: My sites offers Add your site, no example", async ({ page }) => {
  await example(page, false);
  await page.goto("/app/inbox");
  await expect(sidebar(page).getByText("Example · read-only")).toHaveCount(0);
  await expect(sidebar(page).getByRole("link", { name: "Add your site" })).toBeVisible();
});

test("My sites groups verified and followed sites; a followed site keeps its pages", async ({ page }) => {
  await example(page);
  const followed = await importSite(page, GOOD);
  const mine = await importSite(page, VERIFIED);
  await verifyByApi(page, mine.id, "http://127.0.0.1:7801");
  await page.goto(`/app/s/${mine.id}/callers`);
  await expect(sidebar(page).getByRole("link", { name: "Actions & kit" })).toBeVisible();
  const s = sidebar(page);
  await expect(s.getByRole("link", { name: "Callers" })).toHaveAttribute("aria-current", "page");
  await expect(s.locator('[aria-current="page"]')).toHaveCount(1);
  await s.getByRole("button", { name: /My sites/ }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByText("My sites", { exact: true })).toBeVisible();
  await expect(menu.getByText("Following · public view")).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /Add your site/ })).toBeVisible();
  // Each site row is one line: icon, then name over address, then the tick — left-aligned, not stacked.
  for (const row of await menu.getByRole("menuitemradio").all()) {
    const [r, icon, name] = await Promise.all([row.boundingBox(), row.locator("> *").first().boundingBox(), row.locator("span.truncate").first().boundingBox()]);
    expect(r!.height, "row height").toBeLessThan(56);
    expect(name!.x, "name sits right of the icon").toBeGreaterThan(icon!.x + icon!.width);
    expect(Math.abs(icon!.y + icon!.height / 2 - (r!.y + r!.height / 2)), "icon centred in the row").toBeLessThan(6);
    expect(await row.evaluate((e) => getComputedStyle(e).textAlign), "left-aligned").toMatch(/left|start/);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.goto(`/app/s/${followed.id}`);
  await expect(s.getByRole("link", { name: "Verify you run it" })).toBeVisible();
  await expect(s.getByRole("link", { name: "Who's waiting" })).toHaveAttribute("href", `/app/s/${followed.id}/waiting`);
  // A followed site keeps its public Actions & kit page (the alert page sends people there); shares stay owner-only.
  await expect(s.getByRole("link", { name: "Actions & kit" })).toHaveAttribute("href", `/app/s/${followed.id}/actions`);
  await expect(s.getByRole("link", { name: "Verify you run it" })).toBeVisible();
  // Nav is the same on every page.
  const onSite = await navNames(page);
  await page.goto("/app/receipts");
  await expect(s.getByRole("link", { name: "Who's waiting" })).toBeVisible();
  expect(await navNames(page)).toEqual(onSite);
});

test("phones get a bottom bar and a More sheet that Esc closes", async ({ page }) => {
  await example(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/app/inbox");
  const bar = page.getByRole("navigation", { name: "Main" }).last();
  await expect(bar.getByRole("link", { name: /Inbox/ })).toBeVisible();
  await bar.getByRole("button", { name: "More", exact: true }).click();
  const more = page.getByRole("dialog", { name: "More" });
  await expect(more.getByRole("link", { name: "Discover" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeHidden();
  await expect(bar.getByRole("button", { name: "More", exact: true })).toBeFocused();
});
