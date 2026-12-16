// Refine Task 14: Settings tabs by address, Docs search, and Settings' error state.
import { test, expect } from "@playwright/test";

test("?tab= opens that Settings tab, and clicking a tab puts it in the address", async ({ page }) => {
  await page.goto("/app/settings?tab=activity");
  const tabs = page.getByRole("tablist", { name: "Settings" });
  await expect(tabs.getByRole("tab", { name: "Activity record" })).toHaveAttribute("aria-selected", "true");
  await expect(tabs.getByRole("tab")).toHaveText(["Workspace", "Notifications", "AI model", "Developer access", "Activity record"]);
  await tabs.getByRole("tab", { name: "Notifications" }).click();
  await expect(page).toHaveURL(/\/app\/settings\?tab=notifications$/);
  await page.reload();
  await expect(tabs.getByRole("tab", { name: "Notifications" })).toHaveAttribute("aria-selected", "true");
});

test("a Settings hash that isn't a selector doesn't throw, and an old #anchor still picks its tab", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/app/settings#not a selector");
  await expect(page.getByRole("tab", { name: "Workspace" })).toHaveAttribute("aria-selected", "true");
  await page.goto("/app/settings#%E0");
  await expect(page.getByRole("tab", { name: "Workspace" })).toHaveAttribute("aria-selected", "true");
  await page.goto("/app/settings#developer-access");
  await expect(page.getByRole("tab", { name: "Developer access" })).toHaveAttribute("aria-selected", "true");
  expect(errors).toEqual([]);
});

test("Docs search filters its sections, and Replay the tutorial starts it", async ({ page }) => {
  await page.goto("/app/docs");
  const sections = page.locator("main section[id]");
  const all = await sections.count();
  expect(all).toBeGreaterThan(5);
  await page.getByRole("searchbox", { name: "Search the docs" }).fill("NANDA");
  await expect(page.locator("main section[id]:visible")).not.toHaveCount(all);
  await expect(page.locator("#nanda")).toBeVisible();
  await expect(page.locator("#callers")).toBeHidden();
  await page.getByRole("searchbox", { name: "Search the docs" }).fill("zzzz no such words");
  await expect(page.getByText("Nothing in the docs matches.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search the docs" }).fill("");
  await page.getByRole("button", { name: "Replay the tutorial" }).click();
  await expect(page.getByRole("dialog", { name: "Tutorial" })).toContainText("Wait for something");
});
