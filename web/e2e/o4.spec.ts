// Differentiator 4 in the browser: the two-step page and the pair composer, with W3GENT's answers
// served here (the fixtures hold one watchable provider; the Worker's pairing has its own tests).
import { test, expect } from "@playwright/test";

const watch = (n: number, name: string, extra = {}) => ({
  id: "wat_00000000000" + n, siteId: null, capabilityId: null, requestedBy: null, pairId: "pair_000000000001",
  provider: { name, origin: `http://127.0.0.1:880${n}` }, actionName: "get_stock", followupAction: null, feedUrl: `http://127.0.0.1:880${n}/api/stock.json`,
  itemKey: "sku", itemValue: "BAT-1", field: "stock", op: "gt", value: 0, cadence: 300, status: "active", lastMatch: true, lastValue: 3,
  lastRevision: "1", lastSourceTime: null, lastCheckedAt: new Date().toISOString(), lastOkAt: new Date().toISOString(), failures: 0, lastError: null, stale: false,
  dueAt: new Date().toISOString(), createdAt: new Date().toISOString(), describe: { title: `${name}: BAT-1 stock > 0`, condition: "stock > 0" }, drift: null, ...extra,
});
const event = (n: number) => ({ id: "wev_00000000000" + n, watchId: "wat_00000000000" + n, observed: 3, revision: "1", sourceTime: null, createdAt: new Date().toISOString(), pushedAt: null, seenAt: new Date().toISOString(), latestAttempt: null });

test("a pair alert shows both steps, asking about each site in turn", async ({ page }) => {
  await page.route("**/api/watches/wat_000000000001/events/wev_000000000001", (r) => r.fulfill({ json: { ok: true, watch: watch(1, "First shop"), event: event(1), partner: { watch: watch(2, "Second shop"), event: event(2) } } }));
  for (const n of [1, 2]) await page.route(`http://127.0.0.1:880${n}/api/stock.json`, (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { items: [{ sku: "BAT-1", stock: 3 }] } }));
  await page.goto("/app/watches/wat_000000000001/event/wev_000000000001");
  await expect(page.getByRole("heading", { name: "Step 1 of 2 · First shop" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Step 2 of 2 · Second shop" })).toBeVisible();
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  await allow.click();
  await allow.click();
  await expect(page.getByTestId("alert-still-true")).toHaveCount(2);
  // Plain words: no field names, operators or action names on the plan.
  await expect(page.getByRole("heading", { name: "BAT-1 back in stock" })).toHaveCount(2);
  await expect(page.getByRole("main")).toContainText("3 in stock when W3GENT's server checked");
  await expect(page.getByRole("main")).not.toContainText("stock > 0");
});
