// Differentiator 7 through the built site and the local Worker: another agent uses W3GENT over
// MCP and A2A, and the link it is given opens W3GENT's own page, where nothing exists until Start.
import { test, expect } from "@playwright/test";

const SITE = "http://127.0.0.1:8790";

test("MCP, A2A, the card, the check API and the badge answer on the site", async ({ request }) => {
  const mcp = await request.post("/mcp", { data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  expect(mcp.status()).toBe(200);
  expect((await mcp.json()).result.tools.map((t: { name: string }) => t.name)).toEqual(["search_sites", "check_site", "list_watchable", "start_watch", "list_events", "poll_events", "subscribe_webhook", "unsubscribe_webhook"]);
  expect(mcp.headers()["access-control-allow-origin"]).toBe("*");
  expect(mcp.headers()["set-cookie"]).toBeUndefined();
  expect((await request.get("/mcp")).status()).toBe(405);

  const cardResponse = await request.get("/.well-known/agent-card.json");
  expect(cardResponse.headersArray().filter((h) => h.name.toLowerCase() === "access-control-allow-origin").map((h) => h.value)).toEqual(["*"]);
  const card = await cardResponse.json();
  expect(card.supportedInterfaces[0].protocolBinding).toBe("JSONRPC");

  const a2a = await request.post("/a2a", { headers: { "a2a-version": "1.0" }, data: { jsonrpc: "2.0", id: 1, method: "SendMessage", params: { message: { messageId: "m1", role: "ROLE_USER", parts: [{ text: "check " + SITE }] } } } });
  expect((await a2a.json()).result.message.role).toBe("ROLE_AGENT");

  const check = await (await request.get("/api/v1/check?site=" + encodeURIComponent(SITE))).json();
  expect(check.ok).toBe(true);
  expect(typeof check.passed).toBe("boolean");
  const badge = await request.get("/badge.svg?site=" + encodeURIComponent(SITE));
  expect(badge.headers()["content-type"]).toContain("image/svg+xml");
  expect(await badge.text()).toContain("W3GENT files check");
});

test("the link an agent gets opens W3GENT's page, and only Start creates the watch", async ({ page }) => {
  const shop = "http://127.0.0.1:8802";
  await page.request.get(shop + "/__reset");
  await page.request.get(shop + "/__stock?n=0&rev=1");
  const call = await page.request.post("/mcp", { data: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "start_watch", arguments: { site: shop, item: "BAT-1", field: "stock", op: "gt", value: 0 } } } });
  const out = (await call.json()).result.structuredContent;
  expect(out.created).toBe(false);
  const url = new URL(out.url);
  expect(url.pathname).toBe("/watch");
  await page.goto(url.pathname + url.search);
  const card = page.getByTestId("watch-link");
  await expect(card).toContainText("Fixture shop: BAT-1 stock > 0", { timeout: 30_000 });
  const watches = async () => ((await (await page.request.get("/api/watches")).json()).watches as unknown[]).length;
  expect(await watches()).toBe(0);
  await card.getByRole("button", { name: "Start watch" }).click();
  await expect(page.getByTestId("watch-link-done")).toContainText("Watch started");
  expect(await watches()).toBe(1);
});
