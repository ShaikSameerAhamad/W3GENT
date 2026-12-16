// SaaS refine Task 11: the Inbox's tabs, Not now, Mark all as seen, and Receipts' filter, checks, export.
import { test, expect, type Page } from "@playwright/test";

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});
const alert = (id: string, at: string, waiting: boolean, seen = false) => ({
  kind: "alert",
  id,
  watchId: "wat_000000000001",
  title: `Battery back ${id}`,
  provider: "VoltParts",
  field: "stock",
  observed: 3,
  startedFrom: null,
  createdAt: at,
  seen,
  waiting,
  url: `/app/waits/wat_000000000001/alert/${id}`,
});
const A1 = alert("evt_1", "2026-12-15T10:00:00.000Z", true);
const A0 = alert("evt_0", "2026-12-14T10:00:00.000Z", false);
const R1 = {
  kind: "receipt",
  id: "rcp_1",
  provider: "VoltParts",
  summary: "1 × battery",
  reference: "R-1",
  status: "confirmed",
  createdAt: "2026-12-15T11:00:00.000Z",
  url: "/app/receipts#rcp_1",
};

async function inbox(page: Page, unread = 2) {
  const state = { unread };
  await page.route("**/api/inbox", (r) =>
    r.fulfill(
      json({
        ok: true,
        unread: state.unread,
        waiting: [A1],
        latest: [R1, A1, A0],
      }),
    ),
  );
  await page.route("**/api/watches", (r) => r.fulfill(json({ ok: true, unread: state.unread, watches: [] })));
  await page.route("**/api/receipts", (r) => r.fulfill(json({ ok: true, receipts: [] })));
  return state;
}

test("Inbox tabs carry the counts from /inbox and filter the list", async ({ page }) => {
  await inbox(page);
  await page.goto("/app/inbox");
  const tabs = page.getByRole("tablist", { name: "Show" });
  await expect(tabs.getByRole("tab", { name: /All/ })).toContainText("3");
  await expect(tabs.getByRole("tab", { name: /Needs you/ })).toContainText("1");
  await expect(tabs.getByRole("tab", { name: /Alerts/ })).toContainText("1");
  await expect(tabs.getByRole("tab", { name: /Receipts/ })).toContainText("1");
  await expect(page.getByTestId("waiting-alert")).toHaveCount(1);
  await tabs.getByRole("tab", { name: /Receipts/ }).click();
  await expect(page.getByTestId("waiting-alert")).toHaveCount(0);
  await expect(page.locator("main").getByRole("link", { name: /1 × battery/ })).toHaveAttribute("href", "/app/receipts#rcp_1");
  await tabs.getByRole("tab", { name: /Alerts/ }).click();
  await expect(page.locator("main").getByRole("link", { name: /Battery back evt_0/ })).toBeVisible();
});

test("Not now hides the alert at once and brings it back with a toast when the server refuses", async ({ page }) => {
  await inbox(page);
  await page.route("**/api/inbox/dismiss", (r) => r.fulfill(json({ ok: false, reason: "backend_unavailable" }, 500)));
  await page.goto("/app/inbox");
  await page.getByTestId("waiting-alert").getByRole("button", { name: "Not now" }).click();
  await expect(page.getByTestId("toast")).toContainText("Couldn't hide that alert. It's back in the list.");
  await expect(page.getByTestId("waiting-alert")).toHaveCount(1);
});

test("Mark all as seen clears the bell dot", async ({ page }) => {
  const state = await inbox(page);
  let marked = 0;
  await page.route("**/api/inbox/seen", (r) => {
    marked++;
    state.unread = 0;
    return r.fulfill(json({ ok: true, marked: 2 }));
  });
  await page.goto("/app/inbox");
  await expect(page.getByTestId("bell-dot")).toBeVisible();
  await page.getByTestId("mark-seen").click();
  await expect(page.getByTestId("bell-dot")).toHaveCount(0);
  await expect(page.getByTestId("mark-seen")).toHaveCount(0);
  expect(marked).toBe(1);
});

test("an Inbox that can't be reached says so and Retry loads it", async ({ page }) => {
  let fail = true;
  await page.route("**/api/inbox", (r) => (fail ? r.fulfill(json({ ok: false, reason: "backend_unavailable" }, 500)) : r.fulfill(json({ ok: true, unread: 0, waiting: [A1], latest: [A1] }))));
  await page.goto("/app/inbox");
  await expect(page.getByTestId("load-error")).toBeVisible();
  fail = false;
  await page.getByTestId("load-error").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("waiting-alert")).toHaveCount(1);
});

const receipt = (id: string, provider: string, extra: Record<string, unknown> = {}) => ({
  id,
  provider,
  origin: "https://" + provider.toLowerCase() + ".example",
  actionName: "reserve_part",
  via: "watch",
  startedFrom: null,
  field: "stock",
  status: "confirmed",
  reference: id.toUpperCase(),
  summary: `${provider} order`,
  verifyUrl: "https://x.example/check",
  check: null,
  createdAt: "2026-12-15T11:00:00.000Z",
  evidence: {
    value: 3,
    revision: "7",
    sourceTime: "2026-12-15T10:59:00.000Z",
    declarationHash: "0123456789abcdef",
  },
  ...extra,
});

test("Receipts filter by source, Check all and Export, with an evidence line per receipt", async ({ page }) => {
  const list = [receipt("rcp_a", "VoltParts"), receipt("rcp_b", "Mendwell")];
  await page.route("**/api/receipts", (r) => r.fulfill(json({ ok: true, receipts: list })));
  let checked = 0;
  await page.route("**/api/receipts/check", (r) => {
    checked++;
    return r.fulfill(
      json({
        ok: true,
        receipts: list.map((x) => ({
          ...x,
          check: {
            result: "valid",
            providerStatus: "reserved",
            checkedAt: new Date().toISOString(),
          },
        })),
      }),
    );
  });
  await page.route("**/api/receipts/export", (r) => r.fulfill(json({ format: "w3gent-receipts-v1", receipts: list })));
  await page.goto("/app/receipts");
  await expect(page.getByTestId("receipt")).toHaveCount(2);
  await expect(page.getByTestId("receipt").first().getByTestId("receipt-evidence")).toContainText(/stock 3 · revision 7/);
  await page.getByLabel("Source").selectOption("Mendwell");
  await expect(page.getByTestId("receipt")).toHaveCount(1);
  await expect(page.getByTestId("receipt")).toContainText("Mendwell order");
  await page.getByLabel("Source").selectOption("");
  await page.getByRole("button", { name: "Check all" }).click();
  await expect(page.getByTestId("receipt").filter({ hasText: "Provider confirms: reserved" })).toHaveCount(2);
  expect(checked).toBe(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  expect((await download).suggestedFilename()).toBe("w3gent-receipts.json");
});

test("Receipts that can't be loaded say so and Retry loads them", async ({ page }) => {
  let fail = true;
  await page.route("**/api/receipts", (r) => (fail ? r.fulfill(json({ ok: false }, 500)) : r.fulfill(json({ ok: true, receipts: [receipt("rcp_a", "VoltParts")] }))));
  await page.goto("/app/receipts");
  await expect(page.getByTestId("load-error")).toBeVisible();
  fail = false;
  await page.getByTestId("load-error").getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("receipt")).toHaveCount(1);
});
