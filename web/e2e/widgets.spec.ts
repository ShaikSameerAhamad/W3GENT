import { test, expect, type Page } from "@playwright/test";
import { SHOP_CATALOG } from "./shop";

// Live widgets in a real browser: made in plain words on the site's Share & reuse page, opened as a
// link, embedded on another origin (127.0.0.1:7803, where the fixture shop allows its write).
const SHOP = "http://127.0.0.1:7802";
const SHOP_NET = SHOP + "/fixture_shop";
const HOST = "http://127.0.0.1:7803";
const W3GENT = "http://localhost:4100";
const post = (page: Page, path: string, data: unknown = {}) => page.request.post(path, { data, headers: { origin: W3GENT } });

async function shopSite(page: Page) {
  await page.request.get(SHOP + "/__reset");
  await page.goto("/app/discover");
  await page.getByLabel("Site address").fill(SHOP_NET);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true }).click();
  await expect(page.getByText("Imported fixture_shop")).toBeVisible();
  const site = (await (await page.request.get("/api/sites?networkUrl=" + encodeURIComponent(SHOP_NET))).json()).sites[0] as { id: string };
  expect((await post(page, `/api/sites/${site.id}/capabilities`, { bridgeUrl: SHOP + "/bridge/action-bridge.html", providerName: "Fixture shop", catalog: SHOP_CATALOG })).status()).toBe(200);
  return site;
}

test("a maker publishes a live widget in plain words, and visitors see, reserve and get alerts", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const site = await shopSite(page);
  await page.goto(`/app/s/${site.id}/actions`);
  await expect(page.getByRole("heading", { name: "Share & reuse" })).toBeVisible();
  const maker = page.getByTestId("widget-maker");
  await expect(maker.getByText("Share live info")).toBeVisible();
  await expect(maker.getByText("Live stock for one item.")).toBeVisible({ timeout: 20_000 });
  // The developer detail is there, closed.
  await expect(page.getByTestId("for-developers")).not.toHaveAttribute("open", "");
  // Nothing is asked of the site until the required input is filled (owner's test 9).
  const preview = maker.getByTestId("widget-preview");
  await expect(preview.getByText("Fill in Sku to see it here.")).toBeVisible({ timeout: 20_000 });
  await maker.getByPlaceholder("Item SKU").fill("BAT-1");
  // The real widget, live, before publishing.
  await expect(preview.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  await expect(preview).not.toContainText("get_stock");
  await expect(preview).not.toContainText("sku.");
  await maker.getByLabel(/Get an alert/).check();
  await expect(preview.getByRole("button", { name: "Alert me when it's back in stock" })).toBeDisabled();
  await maker.getByRole("button", { name: "Publish widget" }).click();

  const made = page.getByTestId("widget-made");
  await expect(made.getByText("Your live widget is ready")).toBeVisible({ timeout: 20_000 });
  await made.getByRole("button", { name: "Copy embed code" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("data-w3gent-embed=");
  const link = await made.getByLabel("Widget link").inputValue();
  const token = link.split("/embed/")[1];
  await expect(page.getByTestId("your-widgets").getByTestId("widget-card")).toHaveCount(1);

  // The link, full page: live stock; reserving opens only where the shop allows it.
  await page.goto(link);
  const view = page.getByTestId("widget-view");
  await expect(view.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  await expect(view.getByRole("button", { name: "Alert me when it's back in stock" })).toBeEnabled();
  await expect(view.getByRole("link", { name: "Reserve on Fixture shop's own site" })).toBeVisible();
  await expect(view).not.toContainText("get_stock");
  // On the link too, Alert me says a live widget asked (live check, 22 Dec: it said "The assistant").
  const linkPopup = page.waitForEvent("popup");
  await view.getByRole("button", { name: "Alert me when it's back in stock" }).click();
  const linkWin = await linkPopup;
  await expect(linkWin.getByText(/A live widget on localhost:4100 asked W3GENT to watch this for you/)).toBeVisible({ timeout: 20_000 });
  await linkWin.getByRole("button", { name: "Cancel" }).click();
  await expect(view.getByText(/No watch was started/)).toBeVisible({ timeout: 20_000 });

  // Embedded on a host the shop allows: Reserve opens here, and Alert me names the page.
  await page.goto(`${HOST}/?token=${token}`);
  const embed = page.frameLocator("#slot iframe");
  await expect(embed.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });
  await expect(embed.getByRole("button", { name: "Reserve item" })).toBeVisible();
  const popup = page.waitForEvent("popup");
  await embed.getByRole("button", { name: "Alert me when it's back in stock" }).click();
  const win = await popup;
  await expect(win.getByText(/A live widget on 127\.0\.0\.1:7803 asked W3GENT to watch this for you/)).toBeVisible({ timeout: 20_000 });
  await win.getByRole("button", { name: "Cancel" }).click();
  await expect(embed.getByText(/No watch was started|cancelled/i)).toBeVisible({ timeout: 20_000 });

  // A site that can't be reached (owner's test 9: Mendwell on a slow first load) offers Try again.
  await page.route("http://127.0.0.1:7802/bridge/**", (route) => route.abort());
  await page.goto(link);
  await expect(view.getByText("This site couldn't be reached from this page.")).toBeVisible({ timeout: 60_000 });
  await page.unroute("http://127.0.0.1:7802/bridge/**");
  await view.getByRole("button", { name: "Try again" }).click();
  await expect(view.getByRole("definition").filter({ hasText: /^4$/ })).toBeVisible({ timeout: 20_000 });

  // Turned off: the link says so.
  await page.goto(`/app/s/${site.id}/actions`);
  const card = page.getByTestId("widget-card");
  await card.getByRole("button", { name: "Turn off…" }).click();
  await card.getByRole("button", { name: "Turn off", exact: true }).click();
  await expect(card.getByTestId("widget-status")).toHaveText("Turned off");
  await page.goto(link);
  await expect(page.getByText("This live widget was turned off by the person who made it.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Live from the site")).toHaveCount(0);
});
