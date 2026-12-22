// O1: moving around the owner workspace in tests (the site area, its Health sections, the switcher).
import { expect, type Page } from "@playwright/test";

export async function openImported(page: Page) {
  await page.getByRole("link", { name: /^Open / }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}$/);
}
export async function goHealth(page: Page) {
  await page.getByRole("link", { name: "Health", exact: true }).first().click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}\/health$/);
}
export async function goActions(page: Page) {
  await page.getByRole("link", { name: "Share & reuse", exact: true }).first().click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}\/actions/);
  await openDevelopers(page);
}
// Opens a collapsible Health section by its title (if it isn't open already) and returns it.
export async function openSection(page: Page, title: string) {
  const section = page.locator("details", { has: page.locator("summary", { hasText: title }) });
  await expect(section).toHaveCount(1);
  if (!(await section.evaluate((e) => (e as HTMLDetailsElement).open))) await section.locator("summary").click();
  return section;
}
export async function switchTo(page: Page, name: string) {
  await page.getByRole("button", { name: /Switch site|Choose a site/ }).first().click();
  await page.getByRole("menuitemradio", { name: new RegExp(name) }).click();
  await page.waitForURL(/\/app\/s\/site_[0-9a-f]{12}$/);
}
// W3GENT's own agent lives in the Ask panel: open it (once) before typing to it.
export async function openAsk(page: Page) {
  if (!(await page.getByTestId("ask-panel").isVisible())) await page.getByRole("button", { name: "Ask agent" }).first().click();
  await expect(page.getByTestId("ask-panel")).toBeVisible();
}
// Share & reuse keeps the actions, the kit and single shares in a closed "For developers" section.
export async function openDevelopers(page: Page) {
  const d = page.getByTestId("for-developers");
  await expect(d).toBeVisible();
  if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open))) await d.locator("summary").first().click();
}
