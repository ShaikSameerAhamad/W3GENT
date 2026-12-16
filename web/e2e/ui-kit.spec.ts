import { test, expect } from "@playwright/test";

// SaaS refine Task 8: the shared building blocks behave for keyboard and screen-reader users.
test.beforeEach(async ({ page }) => {
  await page.goto("/app/kit-preview");
});

test("tabs move with the arrow keys and say which is selected", async ({ page }) => {
  const tabs = page.getByRole("tablist", { name: "Kit tabs" });
  await tabs.getByRole("tab", { name: "One" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.getByRole("tab", { name: "Two" })).toBeFocused();
  await expect(tabs.getByRole("tab", { name: "Two" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(tabs.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toHaveText("Panel one");
});

test("a sheet closes on Esc and gives focus back to its trigger", async ({ page }) => {
  const open = page.getByRole("button", { name: "Open sheet" });
  await open.click();
  await expect(page.getByRole("dialog", { name: "Kit sheet" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Kit sheet" })).toBeHidden();
  await expect(open).toBeFocused();
});

test("a menu closes on Esc and gives focus back", async ({ page }) => {
  const open = page.getByRole("button", { name: "Open menu" });
  await open.click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(open).toBeFocused();
});

test("a toggle is a switch", async ({ page }) => {
  const sw = page.getByRole("switch", { name: "Kit toggle" });
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
});

test("relative times keep the exact time in the title", async ({ page }) => {
  const t = page.getByTestId("kit-time");
  await expect(t).toHaveText(/min ago|just now/);
  await expect(t).toHaveAttribute("title", /\d{4}-\d{2}-\d{2}/);
});
