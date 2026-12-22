// SaaS refine Task 12: New wait's one address box says what an address is before anything is set up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSource } from "../src/lib/app/source-detect.js";

const res = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function stub(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || "GET", body: init.body ? JSON.parse(init.body) : null });
    for (const [prefix, answer] of routes) if (String(url).startsWith(prefix)) return typeof answer === "function" ? answer() : answer;
    throw new Error("unexpected " + url);
  };
  return { calls, fetchImpl };
}
const FEEDS = { ok: true, provider: { name: "VoltParts", origin: "https://voltparts.example" }, feeds: [{ actionName: "get_stock", itemKey: "sku", fields: ["stock", "price"], cadences: [60], followupAction: "reserve_part", items: [{ sku: "BAT-1", stock: 0, price: 1250 }] }], basis: "declared" };

test("a site that declares a feed is a feed, with its provider and items, read by W3GENT's server", async () => {
  const s = stub([["/api/public/watchable", res(FEEDS)]]);
  const r = await detectSource("voltparts.example/parts/BAT-1", s.fetchImpl);
  assert.deepEqual(r, { kind: "feed", provider: FEEDS.provider, feeds: FEEDS.feeds, items: FEEDS.feeds[0].items });
  assert.equal(s.calls[0].url, "/api/public/watchable?origin=" + encodeURIComponent("https://voltparts.example") + "&items=1");
  assert.equal(s.calls.length, 1);
});

test("a product page on a shop with no W3GENT files is tried as a WooCommerce product", async () => {
  const draft = { provider: { name: "Shop", origin: "https://shop.example" }, item: "pixel-7a-case", itemName: "Zorvane 7A case", current: { value: 1 } };
  const s = stub([
    ["/api/public/watchable", res({ ok: true, provider: null, feeds: [], basis: "none" })],
    ["/api/watches/shop/draft", res({ ok: true, draft })],
  ]);
  const r = await detectSource("https://shop.example/product/pixel-7a-case", s.fetchImpl);
  assert.deepEqual(r, { kind: "woo", url: "https://shop.example/product/pixel-7a-case", product: draft });
  assert.deepEqual(s.calls[1], { url: "/api/watches/shop/draft", method: "POST", body: { url: "https://shop.example/product/pixel-7a-case", field: "in_stock", op: "equals", value: 1, cadence: 900 } });
});

test("neither: the reason says which, and a bare site address is not tried as a product", async () => {
  const none = stub([["/api/public/watchable", res({ ok: true, provider: null, feeds: [], basis: "none" })]]);
  assert.deepEqual(await detectSource("https://plain.example", none.fetchImpl), { kind: "none", reason: "not_watchable" });
  assert.equal(none.calls.length, 1);
  const notShop = stub([
    ["/api/public/watchable", res({ ok: true, provider: null, feeds: [], basis: "none" })],
    ["/api/watches/shop/draft", res({ ok: false, reason: "not_a_shop" }, 422)],
  ]);
  assert.deepEqual(await detectSource("https://plain.example/about", notShop.fetchImpl), { kind: "none", reason: "not_watchable" });
  const down = stub([["/api/public/watchable", res({ ok: false, reason: "declaration_unavailable" }, 503)]]);
  assert.deepEqual(await detectSource("https://slow.example", down.fetchImpl), { kind: "none", reason: "unavailable" });
  const offline = stub([["/api/public/watchable", () => Promise.reject(new TypeError("offline"))]]);
  assert.deepEqual(await detectSource("https://slow.example", offline.fetchImpl), { kind: "none", reason: "unavailable" });
  const nothing = stub([]);
  for (const bad of ["", "   ", "not an address", "ftp://x.example"]) assert.deepEqual(await detectSource(bad, nothing.fetchImpl), { kind: "none", reason: "address" });
  assert.equal(nothing.calls.length, 0);
});
