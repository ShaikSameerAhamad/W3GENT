// Shop owner (demo), 18 Dec 2026 (owner's decision, after the challenge FAQ on two-role flows): on
// VoltParts anyone can play the shop owner and set a sample part's stock, so one judge can see
// watch → alert → approve → receipt alone. The admin page keeps its password; this route changes
// stock only, for listed parts, within limits, and is logged as "demo-owner".
import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { voltEnv, mendEnv, callWorker } from "./helpers.mjs";

const ROUTE = "/api/demo-owner/stock";
const FEED = "/api/public/availability.json";
const set = (env, body, ip = "203.0.113.9", auth) => callWorker(worker, env, "POST", ROUTE, { body, headers: { "x-client-ip": ip }, ...(auth === undefined ? {} : { auth }) });
const feedItem = async (env, sku) => (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items.find((i) => i.sku === sku);

test("sets a listed part's stock: the public feed shows it with a new revision, logged as demo-owner", async () => {
  const env = voltEnv();
  const sku = (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items[0].sku;
  const before = await feedItem(env, sku);
  const r = await set(env, { sku, stock: 0 });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual([r.json.ok, r.json.sku, r.json.stock], [true, sku, 0]);
  const after = await feedItem(env, sku);
  assert.equal(after.stock, 0);
  assert.equal(after.revision, before.revision + 1);
  const restocked = await set(env, { sku, stock: 7 });
  assert.equal(restocked.json.stock, 7);
  assert.equal((await feedItem(env, sku)).stock, 7);
  const events = (await env.DB.prepare("SELECT previous_stock,next_stock,source FROM stock_events WHERE sku=? ORDER BY id").bind(sku).all()).results;
  assert.deepEqual(events.slice(-2).map((e) => ({ ...e })), [
    { previous_stock: before.stock, next_stock: 0, source: "demo-owner" },
    { previous_stock: 0, next_stock: 7, source: "demo-owner" },
  ]);
});

test("refuses hidden demo rows, unknown parts and stock outside 0 to 99", async () => {
  const env = voltEnv();
  const sku = (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items[0].sku;
  for (const body of [{ sku: "DEMO-PXL7A-01", stock: 3 }, { sku: "NOPE-1", stock: 3 }, { sku, stock: -1 }, { sku, stock: 100 }, { sku, stock: 2.5 }, { sku, stock: "5" }, { stock: 5 }, null]) {
    const r = await set(env, body);
    assert.ok(r.status === 400 || r.status === 404, JSON.stringify(body) + " → " + r.status);
    assert.equal(r.json.ok, false);
  }
  assert.equal((await env.DB.prepare("SELECT stock FROM parts WHERE sku='DEMO-PXL7A-01'").first()).stock, 0);
});

test("only through the site's own proxy, and only on VoltParts", async () => {
  const sku = (await callWorker(worker, voltEnv(), "GET", FEED, { auth: null })).json.items[0].sku;
  assert.equal((await set(voltEnv(), { sku, stock: 1 }, "203.0.113.9", null)).status, 403);
  assert.equal((await set(mendEnv(), { sku, stock: 1 })).status, 404);
});

test("one visitor gets 30 changes per 10 minutes", async () => {
  const env = voltEnv();
  const sku = (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items[0].sku;
  for (let i = 0; i < 30; i++) assert.equal((await set(env, { sku, stock: i % 2 })).status, 200);
  const r = await set(env, { sku, stock: 5 });
  assert.equal(r.status, 429);
  assert.match(r.json.reason, /Too many stock changes/);
  assert.equal((await set(env, { sku, stock: 5 }, "198.51.100.4")).status, 200, "another visitor is not blocked");
});
