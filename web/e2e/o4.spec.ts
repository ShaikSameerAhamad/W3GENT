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

test("the booking step offers the shop's free times to pick, in plain words", async ({ page }) => {
  const caps = (["get_open_slots", "book_appointment"] as const).map((actionName, i) => ({
    id: "cap_" + i, siteId: "site_000000000002", actionName, description: "", effect: i ? "irreversible" : "read", availability: "bridge",
    inputSchema: {
      type: "object", required: i ? ["serviceId", "device", "date", "time"] : ["serviceId", "date"],
      properties: {
        serviceId: { type: "string" }, date: { type: "string", description: "Date YYYY-MM-DD from get_open_slots." },
        ...(i ? { device: { type: "string", description: "Exact device model." }, time: { type: "string", enum: ["09:30", "11:00", "14:00"], description: "A free time from get_open_slots, IST." } } : {}),
      },
    },
    bridgeUrl: "http://127.0.0.1:8802/bridge/index.html", providerName: "Second shop", reuse: i ? "write" : "read", embedOrigins: "*", basis: "declared", watch: null, readAt: new Date().toISOString(), siteVerified: false, shares: 0,
  }));
  const slot = { itemKey: "serviceId", itemValue: "screen", field: "days_to_next_slot", op: "lte", value: 2, actionName: "get_open_slots", followupAction: "book_appointment" };
  await page.route("**/api/capabilities", (r) => r.fulfill({ json: { ok: true, capabilities: caps } }));
  await page.route("**/api/watches/wat_000000000001/events/wev_000000000001", (r) => r.fulfill({ json: { ok: true, watch: watch(1, "First shop"), event: event(1), partner: { watch: watch(2, "Second shop", slot), event: { ...event(2), observed: 1, pairSecondary: true } } } }));
  await page.route("http://127.0.0.1:8801/api/stock.json", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { items: [{ sku: "BAT-1", stock: 3 }] } }));
  await page.route("http://127.0.0.1:8802/api/stock.json", (r) => r.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { items: [{ serviceId: "screen", days_to_next_slot: 1 }] } }));
  // The provider's bridge, stood in for: 09:30 is taken, and 1 January 2030 has nothing free.
  await page.route(/\/runtime\/action-transport\.js\?w3g-window$/, (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `export function setActionWindowPrompt() {} export class ActionBridgeClient { async connect() {} dispose() {} async request(t, p) {
        if (t === "catalog") return [{ name: "get_open_slots", effect: "read" }];
        const none = p.args.date === "2030-01-01";
        return { ok: true, date: p.args.date, timezone: "Asia/Kolkata", slots: [{ time: "09:30", available: false }, { time: "11:00", available: !none }, { time: "14:00", available: !none }] };
      } }`,
    }),
  );
  await page.goto("/app/waits/wat_000000000001/alert/wev_000000000001");
  const allow = page.getByRole("dialog").getByRole("button", { name: "Allow", exact: true });
  await allow.click();
  await allow.click();
  const step = page.getByTestId("alert-step").nth(1);
  await expect(step.getByLabel(/^Time/)).toHaveValue("11:00", { timeout: 15_000 });
  await expect(step.getByLabel(/^Time/).locator("option")).toHaveText(["11:00", "14:00"]);
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + 86400000));
  await expect(step.getByLabel(/^Date/)).toHaveValue(tomorrow);
  await expect(step).toContainText("Times in Asia/Kolkata");
  await expect(step).not.toContainText("get_open_slots");
  await step.getByLabel(/^Date/).fill("2030-01-01");
  await expect(step.getByLabel(/^Time/)).toContainText("No free times that day. Pick another date.");
});
