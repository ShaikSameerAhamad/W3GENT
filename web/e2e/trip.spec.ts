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
  await page.goto("/app/trip");
  await expect(page.getByRole("heading", { name: "Fix a Pixel 7a screen" })).toBeVisible();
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

test("the waiting door leads to the trip", async ({ page }) => {
  await page.goto("/app/wait");
  await page.getByRole("link", { name: /Take the full trip/ }).click();
  await page.waitForURL(/\/app\/trip$/);
});
