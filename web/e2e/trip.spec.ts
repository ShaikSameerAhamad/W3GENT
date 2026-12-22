// The one trip: both shops connected and checked from one page, then the question handed to the agents.
import { test, expect, type Page } from "@playwright/test";

async function allowAll(page: Page, until: ReturnType<Page["getByTestId"]>) {
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  await expect(async () => {
    if (await allow.isVisible()) await allow.click();
    await expect(until).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 60_000 });
}

test("connect, check, read and ask: the question is put in the chat box, not sent", async ({ page }) => {
  await page.goto("/app/tour");
  await expect(page.getByRole("heading", { name: "Fix a Zorvane 7A screen" })).toBeVisible();
  await expect(page.getByTestId("trip-step")).toHaveCount(6);
  await page.getByRole("button", { name: "Add both shops" }).click();
  await allowAll(page, page.getByTestId("trip-connected"));
  await page.getByRole("button", { name: "Check their files" }).click();
  await expect(page.getByTestId("trip-checked")).toContainText("checks pass", { timeout: 60_000 });
  await expect(page.getByTestId("trip-checked").locator("li")).toHaveCount(2, { timeout: 60_000 });
  await page.getByRole("button", { name: "Read their public data" }).click();
  await allowAll(page, page.getByTestId("trip-facts"));
  await page.getByRole("button", { name: "Ask the agents" }).click();
  await expect(page.locator('[data-ns-slot="chat"]').getByPlaceholder(/Type a request/)).toHaveValue(/Do not book or reserve anything\./, { timeout: 30_000 });
});

test("New wait leads to the guided tour", async ({ page }) => {
  await page.goto("/app/waits/new");
  await page.getByRole("link", { name: "Take the guided tour" }).click();
  await page.waitForURL(/\/app\/tour$/);
  await expect(page.getByRole("heading", { name: "Fix a Zorvane 7A screen" })).toBeVisible();
});

test("the tour's last step marks Get started's tour done", async ({ page }) => {
  await page.goto("/app/tour");
  await page.getByRole("button", { name: "Add both shops" }).click();
  await allowAll(page, page.getByTestId("trip-connected"));
  await page.getByRole("link", { name: /Share VoltParts' live stock/ }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}\/actions/);
  expect(await page.evaluate(() => localStorage.getItem("w3g:tourDone"))).toBe("1");
});
