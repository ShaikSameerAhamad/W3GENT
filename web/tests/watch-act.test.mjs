import { test } from "node:test";
import assert from "node:assert/strict";
import { recheck, prefillArgs, readFeedItem, evaluate, RECHECK_PURPOSE } from "../src/lib/agentic/watch-act.js";
import * as worker from "../../worker/src/watch-core.js";

const WATCH = { feedUrl: "https://shop.test/api/stock.json", itemKey: "sku", itemValue: "BAT-1", field: "stock", op: "gt", value: 0 };
const web = (body, status = 200) => {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => (calls.push({ url: String(url), init }), new Response(typeof body === "string" ? body : JSON.stringify(body), { status })) };
};

test("recheck asks consent and evaluates the live value", async () => {
  const w = web({ updatedAt: "2026-11-25T10:00:00Z", items: [{ sku: "BAT-1", stock: 3, revision: "7" }] });
  const asked = [];
  const r = await recheck(WATCH, { ask: async (o, p) => (asked.push([o, p, w.calls.length]), true), fetchImpl: w.fetchImpl });
  assert.deepEqual(asked, [["https://shop.test", RECHECK_PURPOSE, 0]]);
  assert.equal(RECHECK_PURPOSE, "recheck its public feed before anything is offered");
  assert.deepEqual(r, { ok: true, value: 3, trueNow: true, sourceTime: "2026-11-25T10:00:00Z", revision: "7" }); // O2: the revision is receipt evidence
  assert.equal(w.calls[0].init.credentials, "omit");
  const gone = await recheck(WATCH, { ask: async () => true, fetchImpl: web({ items: [{ sku: "BAT-1", stock: 0 }] }).fetchImpl });
  assert.equal(gone.trueNow, false);
  assert.deepEqual(await recheck(WATCH, { ask: async () => false, fetchImpl: web({}).fetchImpl }), { ok: false, reason: "consent_denied" });
  assert.deepEqual(await recheck(WATCH, { ask: async () => true, fetchImpl: web("down", 503).fetchImpl }), { ok: false, reason: "feed_unavailable" });
  assert.deepEqual(await recheck(WATCH, { ask: async () => true, fetchImpl: web({ items: [] }).fetchImpl }), { ok: false, reason: "item_not_found" });
});

test("the browser and Worker read the same item from the same feeds", () => {
  const feeds = [
    JSON.stringify({ revision: 6, updatedAt: "t", items: [{ sku: "BAT-1", stock: 0, revision: 4 }] }),
    JSON.stringify([{ sku: "BAT-1", stock: 2, updatedAt: "u" }]),
    JSON.stringify({ items: [{ sku: 1, stock: 5 }] }),
    JSON.stringify({ items: [{ sku: "BAT-1", stock: "3" }] }),
    JSON.stringify({ items: [{ sku: "OTHER", stock: 1 }] }),
    "{bad",
    JSON.stringify({ items: "x" }),
  ];
  for (const f of feeds) {
    for (const key of ["BAT-1", "1"]) assert.deepEqual(readFeedItem(f, "sku", key, "stock"), worker.readFeedItem(f, "sku", key, "stock"), f + " / " + key);
  }
  for (const op of ["gt", "gte", "equals", "lte", "lt"]) for (const v of [-1, 0, 1]) assert.equal(evaluate({ op, value: 0 }, v), worker.evaluate({ op, value: 0 }, v), op + v);
});

test("prefill sets only the item key the action declares", () => {
  const schema = { type: "object", properties: { sku: { type: "string" }, quantity: { type: "integer" } } };
  assert.deepEqual(prefillArgs(schema, WATCH), { sku: "BAT-1" });
  assert.deepEqual(prefillArgs({ type: "object", properties: { serviceId: { type: "string" } } }, WATCH), {});
  assert.deepEqual(prefillArgs(null, WATCH), {});
});

test("the browser reads a JSON Feed exactly as the Worker does", async () => {
  const worker = await import("../../worker/src/watch-core.js");
  const f = JSON.stringify({ version: "https://jsonfeed.org/version/1.1", items: [{ id: "screen", date_modified: "2026-12-03T10:00:00Z", stock: 9, _w3gent: { stock: 3, revision: 7 } }] });
  for (const key of ["screen", "nope"]) assert.deepEqual(readFeedItem(f, "id", key, "stock"), worker.readFeedItem(f, "id", key, "stock"), key);
});
