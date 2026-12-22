// Refine Task 15: the read-only example pages, and Health putting what needs fixing first.
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const EXAMPLE = JSON.parse(readFileSync(new URL("../tests/fixtures/public-dashboard.json", import.meta.url), "utf8"));
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const example = (page: Page) =>
  page.route("**/api/example", (r) =>
    r.fulfill(json({ ok: true, example: { name: EXAMPLE.site.name, origin: EXAMPLE.site.origin, description: "", health: "healthy", checks: EXAMPLE.health.checks, checkedAt: EXAMPLE.health.checkedAt ?? null, verified: true, listed: true, analytics: EXAMPLE.analytics } })),
  );
const noOwnerControls = async (page: Page) => {
  for (const name of [/Check again/, /Run the full test/, /Get my code/, /List publicly/]) await expect(page.getByRole("button", { name })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Share & reuse/ })).toHaveCount(0);
  await expect(page.getByRole("tablist", { name: "Period" })).toHaveCount(0);
};

test("the example Overview shows the published tiles, chart and callers, labelled read-only", async ({ page }) => {
  await example(page);
  await page.goto("/app/example");
  const main = page.locator("main");
  await expect(main.getByText("Example · read-only")).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(EXAMPLE.site.name);
  await expect(main.getByTestId("tile-calls")).toContainText(String(EXAMPLE.analytics.calls.total));
  await expect(main.getByRole("heading", { name: "Calls by site" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Who called" })).toBeVisible();
  await noOwnerControls(page);
});

test("the example's Who's waiting and Health show only what the public dashboard publishes", async ({ page }) => {
  await example(page);
  await page.goto("/app/example/waiting");
  await expect(page.locator("main").getByText("Example · read-only")).toBeVisible();
  await expect(page.locator("main")).toContainText(String(EXAMPLE.analytics.waiting.watching));
  await noOwnerControls(page);
  await page.goto("/app/example/health");
  const main = page.locator("main");
  await expect(main.getByText("Example · read-only")).toBeVisible();
  await expect(main.getByTestId("example-check")).toHaveCount(EXAMPLE.health.checks.length);
  await expect(main).toContainText("Verified owner");
  await expect(main).toContainText("Listed in the open index");
  await noOwnerControls(page);
});

test("without an example configured, the example pages say so and link to the Dashboard", async ({ page }) => {
  await page.route("**/api/example", (r) => r.fulfill(json({ ok: false })));
  await page.goto("/app/example");
  await expect(page.locator("main").getByText("The example isn't available right now.")).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Go to the Dashboard" })).toHaveAttribute("href", "/app");
});

test("Health puts a failing section first", async ({ page }) => {
  await page.goto("/app/discover");
  await page.getByLabel("Search sites, or paste a site address").fill("http://127.0.0.1:7790/fixture_good");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.locator('main [role="status"]:has-text("Imported")')).toBeVisible();
  const site = (await (await page.request.get("/api/sites")).json()).sites[0] as { id: string };
  await page.route(`**/api/sites/${site.id}`, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.tests = [{ id: "test_000000000001", siteId: site.id, outcome: "failed", reason: "agent_error", steps: [], startedAt: new Date().toISOString(), endedAt: new Date().toISOString(), shared: false }];
    await route.fulfill({ response: res, body: JSON.stringify(body) });
  });
  await page.goto(`/app/s/${site.id}/health`);
  const titles = page.locator("main details > summary");
  await expect(titles.first()).toContainText("Network and the full test");
});
