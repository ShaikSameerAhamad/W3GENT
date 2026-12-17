// O1 Task 5: a verified owner's public dashboard link, and the landing page's optional live link.
import { test, expect } from "@playwright/test";
import { openSection } from "./site-nav";

const VERIFIED = "http://127.0.0.1:7801/fixture_verified";

test("a verified owner turns the dashboard on; the link shows health and no workspace data; off makes it 404", async ({ page, browser }) => {
  await page.goto("/app?add=1");
  await page.getByLabel("Your site's address").fill(VERIFIED);
  await page.getByRole("button", { name: "Add site" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}$/);
  const siteId = page.url().split("/app/s/")[1];
  const code = (await (await page.request.post(`/api/sites/${siteId}/verify`, { data: {}, headers: { origin: "http://localhost:4100" } })).json()).verification.code;
  await page.request.put("http://127.0.0.1:7801/.well-known/w3gent-verify.txt", { data: code + "\n" });
  await page.request.post(`/api/sites/${siteId}/verify/check`, { data: {}, headers: { origin: "http://localhost:4100" } });
  await page.goto(`/app/s/${siteId}/health`);
  const section = await openSection(page, "Public dashboard");
  await section.getByRole("button", { name: "Turn on" }).click();
  const link = await page.getByTestId("dashboard-link").inputValue();
  expect(link).toMatch(/\/d\/[A-Za-z0-9_-]{43}$/);
  const workspaceId = (await (await page.request.get("/api/workspace/state")).json()).workspace.id;

  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  const res = await other.goto(link);
  expect(res?.headers()["x-robots-tag"]).toBe("noindex");
  await expect(other.getByTestId("dashboard-title")).toHaveText("Fixture verified on W3GENT");
  await expect(other.getByTestId("dashboard-pill")).toHaveText(/Healthy · 9\/9 checks/);
  const html = await other.content();
  expect(html).not.toContain(workspaceId);
  expect(html).not.toContain(siteId);

  await section.getByRole("button", { name: "Turn off" }).click();
  await expect(section.getByRole("button", { name: "Turn on" })).toBeVisible();
  expect((await other.goto(link))?.status()).toBe(404);
  await stranger.close();
});

test("the landing page (/about) shows no live-dashboard link when none is configured", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("link", { name: "Launch Studio" }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "See a live dashboard" })).toHaveCount(0);
});
