// SaaS refine Task 10: the Dashboard at /app, empty and with real records.
import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const EXAMPLE = JSON.parse(readFileSync(new URL("../tests/fixtures/public-dashboard.json", import.meta.url), "utf8"));
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const example = (page: Page, on = true) =>
  page.route("**/api/example", (r) =>
    r.fulfill(json(on ? { ok: true, example: { name: EXAMPLE.site.name, origin: EXAMPLE.site.origin, description: "", health: "healthy", checks: EXAMPLE.health.checks, checkedAt: null, verified: true, listed: true, analytics: EXAMPLE.analytics } } : { ok: false })),
  );

test("a new workspace sees the teaching Dashboard at once, with the example's real numbers", async ({ page }) => {
  await example(page);
  const urls: string[] = [];
  page.on("framenavigated", (f) => f === page.mainFrame() && urls.push(f.url()));
  await page.goto("/app");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Start in one click" })).toBeVisible();
  await expect(main.getByTestId("dashboard-empty").locator("a.u-r").first()).toHaveAttribute("href", "/app/waits/new?pick=part");
  // Stock is live (anyone can play the shop owner), so the card never claims the part is sold out.
  const first = main.getByTestId("dashboard-empty").locator("a.u-r").first();
  await expect(first).toContainText("Wait for a part");
  await expect(first).not.toContainText("sold-out");
  await expect(first).toContainText("shop owner (demo)");
  await expect(main.getByRole("link", { name: /Take the guided tour/ })).toHaveAttribute("href", "/app/tour");
  await expect(main.getByRole("link", { name: /Add a site you run/ })).toHaveAttribute("href", "/app/add-site");
  const entry = main.getByTestId("example-entry");
  await expect(entry).toHaveAttribute("href", "/app/example");
  await expect(entry).toContainText(`${EXAMPLE.site.name} owner view`);
  await expect(entry).toContainText(`${EXAMPLE.analytics.calls.total} calls in ${EXAMPLE.analytics.days} days`);
  const passed = EXAMPLE.health.checks.filter((c: { status: string }) => c.status === "passed").length;
  expect(passed).toBeGreaterThan(0);
  await expect(entry).toContainText(`${passed} of ${EXAMPLE.health.checks.length} checks pass`);
  await expect(main.getByRole("heading", { name: "W3GENT never" })).toBeVisible();
  await expect(main.getByText("Nothing yet. Alerts, receipts and changes to your sites will show up here.")).toBeVisible();
  await expect(page.getByTestId("skeleton")).toHaveCount(0);
  await expect(page).toHaveURL(/:\d+\/$/);
  expect(urls.filter((u) => !/:\d+\/$/.test(u))).toEqual([]);
});

test("without the example configured, the shop's side is not offered and nothing errors", async ({ page }) => {
  await example(page, false);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Start in one click" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "See it from the shop's side" })).toHaveCount(0);
  await expect(page.getByTestId("load-error")).toHaveCount(0);
});

test("with records: the callout, four counts from the API, newest first, and Get started", async ({ page }) => {
  const alert = (id: string, at: string, waiting: boolean) => ({ kind: "alert", id, watchId: "wat_000000000001", title: `Battery back ${id}`, provider: "VoltParts", field: "stock", observed: 3, startedFrom: null, createdAt: at, seen: false, waiting, url: `/app/waits/wat_000000000001/alert/${id}` });
  const a1 = alert("evt_1", "2026-12-15T10:00:00.000Z", true);
  const a0 = alert("evt_0", "2026-12-14T10:00:00.000Z", false);
  const receipt = { kind: "receipt", id: "rcp_1", provider: "VoltParts", summary: "1 × battery", reference: "R-1", createdAt: "2026-12-15T11:00:00.000Z", url: "/app/receipts#rcp_1" };
  await page.route("**/api/inbox", (r) => r.fulfill(json({ ok: true, unread: 1, waiting: [a1], latest: [a0, receipt, a1] })));
  await page.route("**/api/watches", (r) => r.fulfill(json({ ok: true, unread: 1, watches: [{ id: "wat_000000000001", status: "active" }, { id: "wat_000000000002", status: "paused" }] })));
  await page.route("**/api/receipts", (r) => r.fulfill(json({ ok: true, receipts: [{ id: "rcp_1" }] })));
  await page.goto("/app");
  await expect(page.getByTestId("count-waits")).toHaveText("1");
  await expect(page.getByTestId("count-needs")).toHaveText("1");
  await expect(page.getByTestId("count-receipts")).toHaveText("1");
  await expect(page.getByTestId("count-sites")).toHaveText("0");
  await expect(page.getByTestId("dashboard-callout").getByRole("link", { name: "Open alert" })).toHaveAttribute("href", a1.url);
  const since = page.getByTestId("since").getByRole("link");
  await expect(since).toHaveCount(3);
  await expect(since.nth(0)).toContainText("Receipt from VoltParts");
  await expect(since.nth(1)).toContainText("Battery back evt_1");
  await expect(since.nth(2)).toContainText("Battery back evt_0");
  await expect(page.getByTestId("get-started-count")).toHaveText("2 of 4");
});

test("Not now hides the callout, and brings it back with a message when the server refuses", async ({ page }) => {
  const a1 = { kind: "alert", id: "evt_1", watchId: "wat_000000000001", title: "Battery back", provider: "VoltParts", field: "stock", observed: 3, startedFrom: null, createdAt: "2026-12-15T10:00:00.000Z", seen: false, waiting: true, url: "/app/waits/wat_000000000001/alert/evt_1" };
  await page.route("**/api/inbox", (r) => r.fulfill(json({ ok: true, unread: 1, waiting: [a1], latest: [a1] })));
  await page.route("**/api/watches", (r) => r.fulfill(json({ ok: true, unread: 1, watches: [{ id: "wat_000000000001", status: "active" }] })));
  await page.route("**/api/receipts", (r) => r.fulfill(json({ ok: true, receipts: [] })));
  await page.route("**/api/inbox/dismiss", (r) => r.fulfill({ status: 500, contentType: "application/json", body: "{}" }));
  await page.goto("/app");
  await page.getByTestId("dashboard-callout").getByRole("button", { name: "Not now" }).click();
  await expect(page.getByTestId("toast")).toContainText("It's back in the list");
  await expect(page.getByTestId("dashboard-callout")).toBeVisible();
});

test("on a phone, a long line in Since your last visit is cut short, not wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const receipt = { kind: "receipt", id: "rcp_1", provider: "VoltParts", summary: "Reserved 1 × Zorvane 7A OLED screen (SCR-PXL7A-01), total ₹2,490. No payment collected.", reference: "VP-1", createdAt: "2026-12-15T11:00:00.000Z", url: "/app/receipts#rcp_1" };
  await page.route("**/api/inbox", (r) => r.fulfill(json({ ok: true, unread: 0, waiting: [], latest: [receipt] })));
  await page.route("**/api/watches", (r) => r.fulfill(json({ ok: true, unread: 0, watches: [{ id: "wat_000000000001", status: "active" }] })));
  await page.route("**/api/receipts", (r) => r.fulfill(json({ ok: true, receipts: [{ id: "rcp_1" }] })));
  await page.goto("/");
  const list = page.getByTestId("since");
  await expect(list).toBeVisible();
  const box = (await list.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.goto("/app/inbox");
  const row = (await page.getByRole("link", { name: /Reserved 1 × Zorvane/ }).boundingBox())!;
  expect(row.x + row.width).toBeLessThanOrEqual(390);
});
