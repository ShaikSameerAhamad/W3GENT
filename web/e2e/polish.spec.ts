// The owner's UI notes: readable agent card, the logo, New chat's place, site favicons and a skippable tutorial.
import { test, expect } from "@playwright/test";
import { openAsk } from "./site-nav";

test("the Ask panel shows the logo, a readable agent card and New chat above the messages", async ({ page }) => {
  await page.goto("/app/discover");
  await openAsk(page);
  const panel = page.getByTestId("ask-panel");
  await expect(panel.locator('img[src="/brand/icon-colour-on-dark.svg"]')).toBeVisible();
  const input = panel.getByPlaceholder(/Type a request/);
  await input.waitFor({ timeout: 30_000 });
  const newChat = (await panel.getByRole("button", { name: "New chat" }).boundingBox())!;
  expect(newChat.y).toBeLessThan((await input.boundingBox())!.y - 100);
  await panel.getByRole("tab", { name: "Agent activity" }).click();
  const card = panel.locator(".ns-anode").first();
  await expect(card).toBeVisible();
  expect(await card.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe("rgb(255, 255, 255)");
  await panel.getByRole("tab", { name: "Chat" }).click();
  const button = (await panel.getByRole("button", { name: "New chat" }).boundingBox())!;
  const messages = (await panel.locator(".ns-msgs").boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(messages.y + 1);
});

test("a site with no icon shows its first letter in the dropdown; one with an icon shows it", async ({ page }) => {
  const site = (origin: string, name: string, id: string) => ({ id, networkName: name, networkUrl: origin + "/x", origin, verified: false });
  await page.route("**/api/sites", (r) => r.fulfill({ json: { ok: true, sites: [site("https://has.example", "alpha_shop", "site_aaaaaaaaaaaa"), site("https://none.example", "beta_shop", "site_bbbbbbbbbbbb")] } }));
  const svg = "data:image/svg+xml;base64," + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>').toString("base64");
  await page.route("**/api/sites/*/icon", (r) => r.fulfill({ json: { ok: true, icon: r.request().url().includes("site_aaaa") ? svg : null } }));
  const contacted: string[] = [];
  page.on("request", (r) => /(has|none)\.example/.test(r.url()) && contacted.push(r.url()));
  await page.goto("/app/discover");
  await page.getByRole("button", { name: /Switch site|Choose a site/ }).click();
  const menu = page.getByRole("menu", { name: "Switch site" });
  await expect(menu.locator('img[src^="data:image/svg"]')).toBeVisible();
  await expect(menu.getByTestId("site-letter")).toHaveText("B");
  expect(contacted).toEqual([]);
});

test.describe("tutorial", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("walks through step by step and does not come back after Done", async ({ page }) => {
    await page.goto("/app/discover");
    const tour = page.getByRole("dialog", { name: "Tutorial" });
    await expect(tour).toContainText("1 of 5");
    for (let i = 2; i <= 5; i++) {
      await tour.getByRole("button", { name: "Next" }).click();
      await expect(tour).toContainText(`${i} of 5`);
    }
    await tour.getByRole("button", { name: "Back" }).click();
    await expect(tour).toContainText("4 of 5");
    await tour.getByRole("button", { name: "Next" }).click();
    await tour.getByRole("button", { name: "Done" }).click();
    await expect(tour).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
    await expect(tour).toBeHidden();
  });

  test("it takes the keyboard, and Escape closes it for good", async ({ page }) => {
    await page.goto("/app/discover");
    const tour = page.getByRole("dialog", { name: "Tutorial" });
    await expect(tour).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(tour).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
    await expect(tour).toBeHidden();
  });

  test("Skip closes it for good, and Help can start it again", async ({ page }) => {
    await page.goto("/app/discover");
    const tour = page.getByRole("dialog", { name: "Tutorial" });
    await tour.getByRole("button", { name: "Skip tutorial" }).click();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Discover" })).toBeVisible();
    await expect(tour).toBeHidden();
    await page.goto("/app/docs");
    await page.getByRole("button", { name: "Show the tutorial again" }).click();
    await expect(tour).toContainText("1 of 5");
  });
});
