import { test, expect } from "@playwright/test";

// SaaS refine §5.3: old app URLs (in push notifications, receipts and callbacks already sent) keep working.
test("old app routes redirect permanently, keeping the query", async ({ request }) => {
  const cases: [string, string][] = [
    ["/app/wait", "/app/waits/new"],
    ["/app/wait/new?pick=part", "/app/waits/new?pick=part"],
    ["/app/wait/w_1", "/app/waits/w_1"],
    ["/app/watches", "/app/waits"],
    ["/app/watches/w_1", "/app/waits/w_1"],
    ["/app/watches/W/event/E?x=1", "/app/waits/W/alert/E?x=1"],
    ["/app/trip", "/app/tour"],
    ["/app/activity", "/app/settings#activity"],
  ];
  for (const [from, to] of cases) {
    const r = await request.get(from, { maxRedirects: 0 });
    expect(r.status(), from).toBe(308);
    expect(r.headers()["location"], from).toBe(to);
  }
});

test("an old alert link lands on the alert with its query and hash", async ({ page }) => {
  await page.goto("/app/watches/W/event/E?x=1#act");
  await expect(page).toHaveURL(/\/app\/waits\/W\/alert\/E\?x=1#act$/);
});

test("the redirected pages render", async ({ page }) => {
  for (const path of ["/app/waits", "/app/waits/new", "/app/tour"]) {
    const r = await page.goto(path);
    expect(r?.status(), path).toBe(200);
    await expect(page.locator("main h1").first(), path).toBeVisible();
  }
});
