// Refine Task 16: contrast (WCAG AA), no sideways scroll, visible keyboard focus and reduced motion on
// every app page, at 1440 and 375 px, empty and with data. With EVIDENCE=1 it also saves screenshots
// to a local, untracked folder.
import { test, expect, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";

const EXAMPLE = JSON.parse(readFileSync(new URL("../tests/fixtures/public-dashboard.json", import.meta.url), "utf8"));
const SHOP = "http://127.0.0.1:7802";
const OUT = new URL("../../docs/evidence/plan-refine/", import.meta.url);
const PAGES = ["/app", "/app/waits", "/app/waits/new", "/app/inbox", "/app/receipts", "/app/discover", "/app/compare", "/app/tour", "/app/settings", "/app/docs", "/app/example"];

const exampleOn = (page: Page) =>
  page.route("**/api/example", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, example: { name: EXAMPLE.site.name, origin: EXAMPLE.site.origin, description: "", health: "healthy", checks: EXAMPLE.health.checks, checkedAt: null, verified: true, listed: true, analytics: EXAMPLE.analytics } }) }),
  );

// Every visible text element's contrast against the first solid background behind it.
async function lowContrast(page: Page) {
  return page.evaluate(() => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const blend = (fg: number[], bg: number[]) => (fg.length > 3 && fg[3] < 1 ? fg.slice(0, 3).map((v, i) => v * fg[3] + bg[i] * (1 - fg[3])) : fg.slice(0, 3));
    const bgOf = (el: Element | null): number[] | null => {
      for (let e = el; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.backgroundImage !== "none") return null; // gradients and images: not judged here
        const c = parse(s.backgroundColor);
        if (c.length > 3 ? c[3] > 0.95 : c.length === 3) return c.slice(0, 3);
      }
      return [5, 6, 8];
    };
    const bad: string[] = [];
    for (const el of document.querySelectorAll("main *, header *, nav *")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === "hidden" || Number(s.opacity) < 0.6 || el.closest("[disabled],[aria-disabled=true],[aria-hidden=true]")) continue;
      const bg = bgOf(el);
      if (!bg) continue;
      const fg = blend(parse(s.color), bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) bad.push(`${ratio.toFixed(2)} "${el.textContent!.trim().slice(0, 40)}" (${s.color})`);
    }
    return [...new Set(bad)].slice(0, 10);
  });
}

async function check(page: Page, url: string, label: string) {
  await page.goto(url);
  await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400);
  expect(await lowContrast(page), `${url} contrast`).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${url} sideways`).toBe(true);
  // The first few Tab stops show a focus ring or outline.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    const shown = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return true;
      const s = getComputedStyle(e);
      return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
    });
    expect(shown, `${url} focus ring on Tab ${i + 1}`).toBe(true);
  }
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && Number((a.effect?.getComputedTiming().duration as number) ?? 0) > 20).length);
  expect(running, `${url} animations with reduced motion`).toBe(0);
  if (process.env.EVIDENCE) {
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: new URL(`${label}-${url.replace(/^\/app\/?/, "").replace(/\//g, "-") || "dashboard"}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, "$1"), fullPage: false });
  }
}

for (const width of [1440, 1024, 768, 375]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: width === 375 ? 812 : width === 768 ? 1024 : 900 }, reducedMotion: "reduce" });
    test(`every page, empty, at ${width}px`, async ({ page }) => {
      test.setTimeout(180_000);
      await exampleOn(page);
      for (const url of PAGES) await check(page, url, `${width}-empty`);
    });
    test(`every page, with a site and a wait, at ${width}px`, async ({ page }) => {
      test.setTimeout(240_000);
      await exampleOn(page);
      await page.request.get(SHOP + "/__reset");
      await page.goto("/app/waits/new?pick=part");
      const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
      const start = page.getByRole("button", { name: "Start waiting" });
      for (let i = 0; i < 6 && !(await start.isVisible()); i++) {
        await expect(allow.or(start).first()).toBeVisible({ timeout: 40_000 });
        if (await allow.isVisible()) await allow.click();
      }
      await start.click();
      await page.waitForURL(/\/app\/waits\/wat_/, { waitUntil: "commit" });
      const wait = new URL(page.url()).pathname;
      const site = ((await (await page.request.get("/api/sites")).json()).sites[0] as { id: string }).id;
      for (const url of [...PAGES, wait, `/app/s/${site}`, `/app/s/${site}/health`, `/app/s/${site}/actions`]) await check(page, url, `${width}-data`);
    });
  });
}
