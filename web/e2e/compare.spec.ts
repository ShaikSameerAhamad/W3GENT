// Refine Task 13: Compare with real sites only. Answers come from each site's own agents; Price and
// When rows only from what a site's own feed declares for an item the person picked.
import { test, expect, type Page } from "@playwright/test";

const SHOP = "http://127.0.0.1:7802";
const GOOD = "http://127.0.0.1:7790/fixture_good";

async function add(page: Page, address: string) {
  await page.goto("/app/discover");
  await page.getByLabel("Search sites, or paste a site address").fill(address);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const done = page.locator('main [role="status"]:has-text("Imported"), main [role="alert"]').first();
  for (let i = 0; i < 6 && !(await done.isVisible()); i++) {
    await expect(dialog.getByRole("button", { name: "Allow", exact: true }).or(done).first()).toBeVisible({ timeout: 40_000 });
    if (await dialog.isVisible()) await dialog.getByRole("button", { name: "Allow", exact: true }).click();
  }
  await expect(page.locator('main [role="status"]:has-text("Imported")')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.request.get(SHOP + "/__reset");
});

test("with fewer than two sites Compare offers the two example sites", async ({ page }) => {
  await page.goto("/app/compare");
  const empty = page.getByTestId("compare-empty");
  await expect(empty).toContainText("Compare needs at least two of your sites.");
  await expect(empty.getByRole("button", { name: /^Add .+ and .+$/ })).toBeVisible();
  await expect(empty.getByRole("link", { name: "Discover" })).toHaveAttribute("href", "/app/discover");
});

test("when your sites can't be read, Compare says so and Retry reads them again", async ({ page }) => {
  let fail = true;
  await page.route("**/api/sites", (r) => (fail && r.request().method() === "GET" ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
  await page.goto("/app/compare");
  await expect(page.locator("main").getByRole("alert").filter({ hasText: "Couldn't reach your sites" })).toBeVisible();
  await expect(page.getByTestId("compare-empty")).toHaveCount(0);
  fail = false;
  await page.locator("main").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("compare-empty")).toBeVisible();
});

test("a picked feed item shows only what the feed declares, and the pair check says who has no feed", async ({ page }) => {
  await add(page, SHOP);
  await add(page, GOOD);
  await page.goto("/app/compare");
  await expect(page.getByRole("group", { name: "Sites to compare" })).toContainText("Fixture shop");
  await expect(page.getByTestId("pair-check")).toContainText("Not as one wait: Fixture good publishes no live data W3GENT can wait on.");
  await page.getByRole("button", { name: "Pick an item" }).click();
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  const select = page.getByLabel("Item from Fixture shop");
  await expect(allow.or(select).first()).toBeVisible({ timeout: 30_000 });
  if (await allow.isVisible()) await allow.click();
  await select.selectOption("BAT-1");
  // The fixture feed declares stock only: no Price or When row is invented, and no Together line.
  await expect(page.getByTestId("compare-no-rows")).toContainText("Fixture shop's feed gives no price or time for BAT-1.");
  await expect(page.getByTestId("compare-rows")).toHaveCount(0);
  await expect(page.getByTestId("compare-together")).toHaveCount(0);
});
