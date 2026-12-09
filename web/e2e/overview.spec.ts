// The workspace dashboard (/app/overview): everything in this browser's workspace at a glance, one
// click from the sidebar, built from the records the other pages read.
import { test, expect } from "@playwright/test";

const W3GENT = "http://localhost:3100";
const GOOD = "http://127.0.0.1:8790/fixture_good";
const WOO = "http://127.0.0.1:8809";

test("the sidebar's Dashboard shows an empty workspace plainly, with ways in", async ({ page }) => {
  await page.goto("/app/watches");
  await page.getByRole("complementary", { name: "W3GENT" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/\/app\/overview$/);
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await expect(page.getByTestId("workspace-id")).toHaveText(/^ws_[0-9a-f]+$/);
  for (const id of ["overview-sites", "overview-watches", "overview-alerts", "overview-receipts"]) await expect(page.getByTestId(id)).toHaveText("0");
  await expect(page.getByText("No sites yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add your site" })).toHaveAttribute("href", "/app?add=1");
  await expect(page.getByRole("link", { name: "agent-manifest.json" })).toHaveAttribute("href", "/agent-manifest.json");
});

test("the dashboard counts sites, watches and activity, and links to each", async ({ page }) => {
  // A site from Discover and a watch on the fixture shop, through the same API the pages use.
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(GOOD);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText(/Imported /)).toBeVisible();
  await page.request.get(WOO + "/__woo?price=1500&stock=1");
  const made = await page.request.post("/api/watches/shop", { data: { url: WOO + "/product/mug/", field: "price", op: "lte", value: 12, cadence: 900 }, headers: { origin: W3GENT } });
  expect(made.status(), await made.text()).toBe(200);

  await page.goto("/app/overview");
  await expect(page.getByTestId("overview-sites")).toHaveText("1");
  await expect(page.getByTestId("overview-watches")).toHaveText("1");
  const sites = page.getByTestId("overview-site");
  await expect(sites).toHaveCount(1);
  await expect(sites.getByRole("link")).toHaveAttribute("href", /^\/app\/s\/site_[0-9a-f]{12}$/);
  const watch = page.getByTestId("overview-watch");
  await expect(watch).toContainText("Enamel Camp Mug & Lid");
  await expect(watch).toContainText("Active");
  await expect(watch.getByRole("link")).toHaveAttribute("href", /^\/app\/watches\/wat_[0-9a-f]{12}$/);
  // Recent activity names what happened in words and links to the full log.
  await expect(page.getByTestId("overview-activity").first()).toBeVisible();
  await expect(page.getByTestId("overview-activity").filter({ hasText: "Watch started" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "All activity" })).toHaveAttribute("href", "/app/settings#activity");
});
