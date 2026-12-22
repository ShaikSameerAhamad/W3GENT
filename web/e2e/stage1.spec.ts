// Plan 8: what the official Stage 1 check needs. The home address opens the product; the landing lives
// at /about; the Ask agent button names the panel it opens; the tutorial never sits over the chat.
// With STAGE1_CHECK=<path to agentic-web's conformance/check_site.mjs> it also runs the official check.
import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

test("the home address opens the app, and the landing page lives at /about", async ({ page, request }) => {
  // The Dashboard is served at the clean home address itself; the old /app address moves there.
  expect((await request.get("/", { maxRedirects: 0 })).status()).toBe(200);
  const old = await request.get("/app", { maxRedirects: 0 });
  expect(old.status()).toBe(307);
  expect(old.headers()["location"]).toMatch(/^(https?:\/\/[^/]+)?\/$/);
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && /hydrat|Content Security/i.test(m.text()) && errors.push(m.text()));
  await page.goto("/app");
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard/ })).toBeVisible();
  // Moving away and back keeps the clean address and the same page (no reload, so an open chat stays).
  const side = page.getByRole("complementary", { name: "W3GENT" });
  await expect(side.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  await page.evaluate(() => ((window as unknown as { kept: boolean }).kept = true));
  await side.getByRole("link", { name: "Waits" }).click();
  await expect(page).toHaveURL(/\/app\/waits$/);
  await side.getByRole("link", { name: "Dashboard" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard/ })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
  expect(errors).toEqual([]);
  await page.getByRole("complementary", { name: "W3GENT" }).getByRole("link", { name: "About W3GENT" }).click();
  await expect(page).toHaveURL(/\/about$/);
  const about = await request.get("/about");
  expect(about.status()).toBe(200);
  expect(await about.text()).toContain("/textures/globe/marble_albedo.webp");
});

test.describe("first visit", () => {
  // The tutorial shows on a first visit; the config marks it seen for every other test.
  test.use({ storageState: { cookies: [], origins: [] } });
  test("Ask agent names the panel it opens, and the tutorial steps aside while it is open", async ({ page }) => {
  await page.goto("/app");
  const tutorial = page.getByRole("dialog", { name: "Tutorial" });
  await expect(tutorial).toBeVisible();
  const ask = page.getByRole("banner").getByRole("button", { name: "Ask agent" });
  await expect(ask).toHaveAttribute("aria-controls", "ask-panel");
  await expect(ask).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#ask-panel")).toBeHidden();
  await ask.click();
  await expect(page.locator("#ask-panel")).toBeVisible();
  await expect(ask).toHaveAttribute("aria-expanded", "true");
  await expect(tutorial).toBeHidden();
  const box = page.locator('#ask-panel [data-agent-check="input"]');
  await expect(box).toBeVisible({ timeout: 20_000 });
  await box.click();
  await page.keyboard.type("hello");
  await expect(box).toHaveValue("hello");
  await expect(box).toBeFocused();
  });
});

test("the official Stage 1 check passes on the home address", async ({ baseURL }, info) => {
  test.skip(!process.env.STAGE1_CHECK, "set STAGE1_CHECK to agentic-web's conformance/check_site.mjs");
  test.setTimeout(900_000);
  const r = spawnSync(process.execPath, [process.env.STAGE1_CHECK!, baseURL + "/", "--local-site"], { encoding: "utf8", timeout: 880_000 });
  writeFileSync(info.outputPath("stage1-report.txt"), r.stdout + r.stderr);
  console.log(r.stdout.split("\n").filter((l) => /^(PASS|FAIL|WARN)|^Result|^Not checked|turn [A-C]/.test(l)).join("\n"));
  expect(r.stdout).toMatch(/^Result: PASS/m);
});

// Plan 8: the live official check opened "AI model settings" to read the key setup, then could not
// find its way back to the chat box; and pressing Escape on a "Review actions" dialog also closed
// the whole Ask panel, so no later turn could be typed.
test("each agent panel tab names the part it shows, so the chat box can be found again", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("banner").getByRole("button", { name: "Ask agent" }).click();
  const panel = page.locator("#ask-panel");
  const chatTab = panel.getByRole("tab", { name: "Chat" });
  await panel.getByRole("tab", { name: "AI model settings" }).click();
  await expect(panel.locator('[data-agent-check="input"]')).toBeHidden();
  const chatPart = await chatTab.getAttribute("aria-controls");
  expect(chatPart).toBeTruthy();
  await expect(page.locator(`#${chatPart}[role="tabpanel"] [data-agent-check="input"]`)).toHaveCount(1);
  await chatTab.click();
  await expect(panel.locator('[data-agent-check="input"]')).toBeVisible();
  await expect(chatTab).toHaveAttribute("aria-selected", "true");
});

test("Escape on a review dialog answers the dialog and leaves the chat open", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("banner").getByRole("button", { name: "Ask agent" }).click();
  await expect(page.locator("#ask-panel")).toBeVisible();
  await page.evaluate(() => {
    const d = document.createElement("dialog");
    d.id = "review";
    d.innerHTML = "<p>Review actions</p><button>Yes</button><button>No</button>";
    d.addEventListener("cancel", (e) => { e.preventDefault(); d.close(); d.remove(); });
    document.body.append(d);
    d.showModal();
  });
  await page.keyboard.press("Escape");
  await expect(page.locator("#review")).toHaveCount(0);
  await expect(page.locator("#ask-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#ask-panel")).toBeHidden();
});
