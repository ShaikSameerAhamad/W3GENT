// O1: the workspace on a phone (375 × 812): no sideways scrolling, a bottom bar, a More sheet and a
// full-screen Ask panel.
import { test, expect, type Page } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 } });
const GOOD = "http://127.0.0.1:7790/fixture_good";

async function addGood(page: Page) {
  await page.goto("/app?add=1");
  await page.getByLabel("Your site's address").fill(GOOD);
  await page.getByRole("button", { name: "Add site" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}$/);
  return page.url();
}
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test("no page scrolls sideways at phone width", async ({ page }) => {
  const overview = await addGood(page);
  for (const url of [overview, overview + "/health", overview + "/actions", "/app/waits", "/app/waits/new", "/app/discover", "/app/settings"]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.getByTestId("skeleton")).toHaveCount(0, { timeout: 20_000 });
    expect(await noSideScroll(page), url).toBe(true);
  }
});

test("the bottom bar and the More sheet reach every section", async ({ page }) => {
  await addGood(page);
  const bar = page.getByRole("navigation", { name: "Main" }).last();
  await expect(bar.getByRole("link", { name: "Overview" })).toBeVisible();
  // O2: the bar is Overview · Callers · Inbox · More (the approved Phone mockup).
  await bar.getByRole("link", { name: "Inbox" }).click();
  await page.waitForURL(/\/app\/inbox$/);
  await bar.getByRole("button", { name: "More", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "More" });
  await expect(sheet.getByRole("link", { name: "Health" })).toBeVisible();
  await sheet.getByRole("link", { name: "Settings" }).click();
  await page.waitForURL(/\/app\/settings$/);
});

test("Ask opens full screen on a phone and closes with its button", async ({ page }) => {
  await addGood(page);
  await page.getByRole("button", { name: "Ask agent" }).first().click();
  const panel = page.getByTestId("ask-panel");
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(370);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
});
