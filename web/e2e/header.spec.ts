// The app header: one frame over every /app page, holding the things that work from anywhere.
import { test, expect, devices } from "@playwright/test";

test("the header holds search, agent files, alerts and Ask agent; the sidebar holds only places", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/app/discover");
  const header = page.getByRole("banner");
  await expect(header.getByRole("button", { name: /Switch site|Choose a site/ })).toBeVisible();
  await expect(header.getByRole("link", { name: "W3GENT home" })).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Search or ask" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Agent files" })).toBeVisible();
  await expect(header.getByRole("link", { name: /^Alerts/ })).toHaveAttribute("href", "/app/inbox");
  await expect(header.getByRole("button", { name: "Ask agent" })).toBeVisible();
  const side = page.getByRole("complementary", { name: "W3GENT" });
  await expect(side.getByRole("button")).toHaveCount(0);
  await expect(side.getByRole("link", { name: "Compare", exact: true })).toHaveAttribute("href", "/app/compare");
});

test("Compare is marked as the open page, not Discover", async ({ page }) => {
  await page.goto("/app/compare");
  const side = page.getByRole("complementary", { name: "W3GENT" });
  await expect(side.getByRole("link", { name: "Compare", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(side.getByRole("link", { name: "Discover", exact: true })).not.toHaveAttribute("aria-current", "page");
});

test("Agent files opens the links a judge needs, and Esc closes it", async ({ page, request }) => {
  await page.goto("/app/discover");
  await page.getByRole("button", { name: "Agent files" }).click();
  const menu = page.getByTestId("agent-files");
  await expect(menu).toBeVisible();
  const hrefs = await menu.getByRole("link").evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  expect(hrefs).toEqual(["/agent-manifest.json", "/w3gent.network.json", "/runtime/index.js", "/links.json", "/.well-known/agent-card.json", "/app/docs", "https://github.com/ShaikSameerAhamad/W3GENT"]);
  for (const href of hrefs.filter((h) => h.startsWith("/"))) expect((await request.get(href)).status(), href).toBe(200);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

const { defaultBrowserType: _browser, ...pixel7 } = devices["Pixel 7"];
void _browser;
test.describe("on a phone", () => {
  test.use(pixel7);
  test("the header fits, and More still reaches agent files", async ({ page }) => {
    await page.goto("/app/discover");
    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: "Ask agent" })).toBeInViewport();
    await expect(header.getByRole("button", { name: "Search or ask" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("button", { name: "Agent files" }).click();
    await expect(page.getByTestId("agent-files").getByRole("link", { name: /Source code/ })).toBeInViewport();
  });
});

test("at 320px the switcher stays readable and its menu stays on screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await page.goto("/app/discover");
  const button = page.getByRole("button", { name: /Switch site|Choose a site/ });
  expect((await button.boundingBox())!.width).toBeGreaterThanOrEqual(100);
  await button.click();
  const box = (await page.getByRole("menu", { name: "Switch site" }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.y + box.height).toBeLessThanOrEqual(560);
});

test("a deep link lands below the header, and Ctrl K closes the agent files", async ({ page }) => {
  await page.goto("/app/settings#notifications");
  await expect(page.locator("#notifications")).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop)).toBe("72px");
  await page.getByRole("button", { name: "Agent files" }).click();
  await page.keyboard.press("Control+k");
  await expect(page.getByTestId("agent-files")).toBeHidden();
});

test("header and sidebar make one frame, with the site dropdown in their corner", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/app/discover");
  const side = (await page.getByRole("complementary", { name: "W3GENT" }).boundingBox())!;
  const head = (await page.getByRole("banner").first().boundingBox())!;
  expect(side.x).toBe(0);
  expect(side.y).toBe(head.y + head.height);
  const corner = (await page.getByTestId("frame-corner").boundingBox())!;
  expect(corner.x).toBe(0);
  expect(corner.width).toBe(side.width);
  await expect(page.getByTestId("frame-corner").getByRole("button", { name: /Switch site|Choose a site/ })).toBeVisible();
});

for (const [width, from, to] of [[900, 72, 244], [1280, 244, 72]]) {
  test(`at ${width}px the sidebar can be switched between icons and full, and it is remembered`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/app/discover");
    const side = page.getByRole("complementary", { name: "W3GENT" });
    const wide = async () => (await side.boundingBox())!.width;
    await expect.poll(wide).toBe(from);
    await page.getByRole("button", { name: /(Expand|Collapse) sidebar/ }).click();
    await expect.poll(wide).toBe(to);
    await expect(side.getByText("Discover", { exact: true })).toBeVisible({ visible: to === 244 });
    await page.reload();
    await expect.poll(wide).toBe(to);
  });
}
