import { test } from "node:test";
import assert from "node:assert/strict";
import { previewFeed, PREVIEW_PURPOSE } from "../src/lib/agentic/watch-preview.js";

const DECL = { feed_url: "https://voltparts-agentic.vercel.app/api/public/availability.json", item_key: "sku", safe_fields: [{ name: "stock", type: "integer" }, { name: "price", type: "number" }], min_poll_interval_seconds: 60 };
const FEED = { revision: 6, updatedAt: "2026-11-25T05:19:23.285Z", items: [{ sku: "BAT-1", stock: 0, price: 1250, secret: "x", revision: 4 }, { sku: "BAT-2", stock: 5, price: 990 }, { nokey: true, stock: 1 }] };
const web = (body, status = 200) => {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => (calls.push({ url: String(url), init }), new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) };
};

test("the preview asks consent before fetching and lists items with safe fields only", async () => {
  const w = web(FEED);
  const asked = [];
  const r = await previewFeed(DECL, { ask: async (origin, purpose) => (asked.push([origin, purpose, w.calls.length]), true), fetchImpl: w.fetchImpl });
  assert.deepEqual(asked, [["https://voltparts-agentic.vercel.app", PREVIEW_PURPOSE, 0]]);
  assert.equal(PREVIEW_PURPOSE, "read its public feed to show what can be watched");
  assert.equal(w.calls[0].url, DECL.feed_url);
  assert.equal(w.calls[0].init.credentials, "omit");
  assert.deepEqual(r, { ok: true, items: [{ key: "BAT-1", values: { stock: 0, price: 1250 } }, { key: "BAT-2", values: { stock: 5, price: 990 } }], top: { updatedAt: "2026-11-25T05:19:23.285Z" } });
  const bare = await previewFeed(DECL, { ask: async () => true, fetchImpl: web([{ sku: "A", stock: 1 }]).fetchImpl });
  assert.deepEqual(bare.items, [{ key: "A", values: { stock: 1 } }]);
});

// SaaS refine Task 13: Compare's Price row needs the feed's own currency and source time, nothing else.
test("the preview keeps only the feed's currency and update time from its top level", async () => {
  const r = await previewFeed(DECL, { ask: async () => true, fetchImpl: web({ ...FEED, currency: "INR", owner: "x", token: "y" }).fetchImpl });
  assert.deepEqual(r.top, { currency: "INR", updatedAt: "2026-11-25T05:19:23.285Z" });
  const odd = await previewFeed(DECL, { ask: async () => true, fetchImpl: web({ items: FEED.items, currency: 5, updatedAt: "not a time" }).fetchImpl });
  assert.deepEqual(odd.top, {});
  const bare = await previewFeed(DECL, { ask: async () => true, fetchImpl: web([{ sku: "A", stock: 1 }]).fetchImpl });
  assert.deepEqual(bare.top, {});
});

test("a declined card fetches nothing", async () => {
  const w = web(FEED);
  assert.deepEqual(await previewFeed(DECL, { ask: async () => false, fetchImpl: w.fetchImpl }), { ok: false, reason: "consent_denied" });
  assert.equal(w.calls.length, 0);
});

test("a non-JSON or oversized feed is invalid_feed; an error answer is feed_unavailable", async () => {
  const yes = async () => true;
  assert.deepEqual(await previewFeed(DECL, { ask: yes, fetchImpl: web("{nope").fetchImpl }), { ok: false, reason: "invalid_feed" });
  assert.deepEqual(await previewFeed(DECL, { ask: yes, fetchImpl: web("x".repeat(262145)).fetchImpl }), { ok: false, reason: "invalid_feed" });
  assert.deepEqual(await previewFeed(DECL, { ask: yes, fetchImpl: web({ items: "x" }).fetchImpl }), { ok: false, reason: "invalid_feed" });
  assert.deepEqual(await previewFeed(DECL, { ask: yes, fetchImpl: web("down", 503).fetchImpl }), { ok: false, reason: "feed_unavailable" });
  const thrown = { fetchImpl: async () => { throw new TypeError("Failed to fetch"); } };
  assert.deepEqual(await previewFeed(DECL, { ask: yes, ...thrown }), { ok: false, reason: "feed_unavailable" });
  const many = { items: Array.from({ length: 250 }, (_, i) => ({ sku: "S" + i, stock: i })) };
  assert.equal((await previewFeed(DECL, { ask: yes, fetchImpl: web(many).fetchImpl })).items.length, 200);
});

test("a JSON Feed previews its _w3gent numbers under each id", async () => {
  const w = web({ version: "https://jsonfeed.org/version/1.1", items: [{ id: "screen", _w3gent: { stock: 3, price: 5 } }] });
  const r = await previewFeed({ ...DECL, item_key: "id" }, { ask: async () => true, fetchImpl: w.fetchImpl });
  assert.deepEqual(r.items, [{ key: "screen", values: { stock: 3, price: 5 } }]);
});
