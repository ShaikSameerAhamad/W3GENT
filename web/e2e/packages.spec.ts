import { test, expect, type Page } from "@playwright/test";

// Plan 7b: checking sites for WebAgentica agent packages. "pkgsite" (127.0.0.1:8808) links a signed
// package, an unsigned one, and one on another origin (127.0.0.1:8790) that must not be followed.
const PKG = "http://127.0.0.1:8808";
const GOOD = "http://127.0.0.1:8790";
const SHOP = "http://127.0.0.1:8802";

async function check(page: Page, address: string, decision: "Allow" | "Don't allow" = "Allow") {
  await page.goto("/app/discover");
  const box = page.getByTestId("package-check");
  await box.getByLabel("Site or package address").fill(address);
  await box.getByRole("button", { name: "Check for agent packages" }).click();
  const dialog = page.getByRole("dialog");
  // The card shows unless this tab already allowed the origin (remembered per session).
  const settled = box.getByTestId("package-card").first();
  await expect(dialog.or(settled).first()).toBeVisible({ timeout: 20_000 });
  if (await dialog.isVisible()) {
    await expect(dialog).toContainText("Nothing is installed or run.");
    await dialog.getByRole("button", { name: decision, exact: true }).click();
  }
  return box;
}

test("checking a site shows its signed package as verified with the signer and what it asks for", async ({ page }) => {
  const box = await check(page, PKG);
  const card = box.getByTestId("package-card").filter({ hasText: "/agent.pkg" }).first();
  await expect(card).toContainText("Verified", { timeout: 20_000 });
  await expect(card).toContainText("Example Shop Agent 1.0.0");
  await expect(card).toContainText("Example Shop (as the package says)");
  await expect(card).toContainText(/Signed by key sha256:[0-9a-f]{12}…/);
  await expect(card).toContainText("The signature proves who signed these exact files, not that the publisher is who it says or that the agent is safe.");
  await expect(card.getByTestId("package-permissions")).toContainText("network.shop");
  await expect(card.getByTestId("package-permissions")).toContainText("personal.read");
  await expect(card.getByTestId("package-tools")).toContainText("search-parts");
  await expect(card.getByTestId("package-tools")).toContainText("shop.example");
  await expect(card.getByTestId("package-budget")).toContainText("20,000 tokens");
  await expect(card).toContainText("W3GENT doesn't run packages.");
});

test("an unsigned package says so", async ({ page }) => {
  const box = await check(page, PKG);
  await expect(box.getByTestId("package-card").filter({ hasText: "other.agent.pkg" })).toContainText("Unsigned", { timeout: 20_000 });
});

test("the offsite link isn't followed", async ({ page }) => {
  const box = await check(page, PKG);
  await expect(box.getByTestId("package-card").first()).toBeVisible({ timeout: 20_000 });
  const log = (await (await page.request.get(GOOD + "/__log")).json()) as Array<{ path: string }>;
  expect(log.some((l) => l.path.includes("elsewhere.agent.pkg"))).toBe(false);
  await expect(box.getByTestId("package-card")).toHaveCount(2);
});

test("Don't allow checks nothing", async ({ page }) => {
  const box = await check(page, PKG, "Don't allow");
  await expect(box).toContainText("Nothing was checked.");
  expect((await (await page.request.get("/api/packages")).json()).checks).toEqual([]);
});

test("the trust card of an imported site that publishes a package says so", async ({ page }) => {
  await page.request.get(SHOP + "/__reset");
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(SHOP + "/fixture_shop");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_shop")).toBeVisible();
  await check(page, SHOP + "/agent.pkg");
  await expect(page.getByTestId("package-card").first()).toContainText("Verified", { timeout: 20_000 });
  const site = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP + "/fixture_shop"))).json()).sites[0];
  await page.goto(`/app/s/${site.id}/health`);
  await page.locator("summary", { hasText: "Trust card and agent package" }).click();
  // A neutral pointer: the trust words and the status live on the package card, not here.
  const line = page.getByTestId("trust-agent-package");
  await expect(line).toHaveText("Links an agent package · see what W3GENT found on Discover");
  await expect(line).not.toContainText("verified");
});
