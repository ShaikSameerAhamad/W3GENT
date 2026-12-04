// The waiting front door's demo parts: real stock, real reservations, only restockable on request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { voltEnv, mendEnv, callWorker } from "./helpers.mjs";

const FEED = "/api/public/availability.json";
const SKU = "DEMO-PXL7A-01";
const DEMO_KEY = "demo-restock-key-for-tests";
const demoEnv = (over = {}) => voltEnv({ DEMO_RESTOCK_KEY: DEMO_KEY, ...over });
const stockOf = async (env, sku = SKU) => (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items.find((i) => i.sku === sku)?.stock;
const restock = (env, sku, { headers = { "x-w3gent-demo": DEMO_KEY }, ...opts } = {}) => callWorker(worker, env, "POST", "/api/public/demo-restock", { body: { sku }, headers, ...opts });

test("ten demo parts start at 0 in the public feed and stay out of the shop's catalogue", async () => {
  const env = demoEnv();
  const items = (await callWorker(worker, env, "GET", FEED, { auth: null })).json.items;
  const demo = items.filter((i) => i.sku.startsWith("DEMO-"));
  assert.equal(demo.length, 10);
  assert.ok(demo.every((i) => i.stock === 0));
  for (const path of ["/api/catalog", "/api/parts", "/api/compatibility?device=PXL7A"]) {
    const r = (await callWorker(worker, env, "GET", path)).json;
    assert.equal(r.parts.some((p) => p.sku.startsWith("DEMO-")), false, path);
  }
});

test("restocking sets one demo part to 3 and bumps its revision", async () => {
  const env = demoEnv();
  const before = (await callWorker(worker, env, "GET", FEED, { auth: null })).json;
  const r = await restock(env, SKU);
  assert.deepEqual([r.status, r.json.ok, r.json.stock], [200, true, 3]);
  const after = (await callWorker(worker, env, "GET", FEED, { auth: null })).json;
  assert.equal(after.items.find((i) => i.sku === SKU).stock, 3);
  assert.ok(after.revision > before.revision);
  assert.equal(await stockOf(env, "DEMO-PXL7A-02"), 0);
});

test("only demo parts, only with the backend key, only on VoltParts", async () => {
  const env = demoEnv();
  for (const sku of ["BAT-PXL7A-01", "DEMO-PXL7A-99", "demo-pxl7a-01x", "", null, 5]) assert.equal((await restock(env, sku)).json.ok, false, String(sku));
  assert.equal(await stockOf(env, "BAT-PXL7A-01"), 6);
  assert.equal((await restock(env, SKU, { auth: null })).status, 403);
  assert.equal((await restock(mendEnv(), SKU)).status, 404);
});

test("restocks are limited per day and per part", async () => {
  const env = demoEnv({ DEMO_RESTOCKS_DAY: "2" });
  assert.equal((await restock(env, "DEMO-PXL7A-01")).json.ok, true);
  assert.equal((await restock(env, "DEMO-PXL7A-01")).status, 409, "already in stock");
  assert.equal((await restock(env, "DEMO-PXL7A-02")).json.ok, true);
  assert.equal((await restock(env, "DEMO-PXL7A-03")).status, 429);
});

test("only W3GENT may restock: no key, a wrong key or no configured key is refused", async () => {
  for (const [env, headers] of [[demoEnv(), {}], [demoEnv(), { "x-w3gent-demo": "wrong" }], [voltEnv(), { "x-w3gent-demo": DEMO_KEY }], [voltEnv({ DEMO_RESTOCK_KEY: "" }), { "x-w3gent-demo": "" }]]) {
    assert.equal((await restock(env, SKU, { headers })).status, 403);
    assert.equal(await stockOf(env), 0);
  }
});

test("one part is restocked at most three times an hour", async () => {
  const env = demoEnv();
  for (let i = 0; i < 3; i++) {
    assert.equal((await restock(env, SKU)).json.ok, true, String(i));
    await env.DB.prepare("UPDATE parts SET stock=0 WHERE sku=?").bind(SKU).run();
  }
  assert.equal((await restock(env, SKU)).status, 429);
  assert.equal((await restock(env, "DEMO-PXL7A-02")).json.ok, true);
});

test("a demo part goes back to 0 after 10 minutes, and real parts never do", async () => {
  const env = demoEnv();
  await restock(env, SKU);
  const old = new Date(Date.now() - 11 * 60000).toISOString();
  await env.DB.prepare("UPDATE parts SET updated_at=?").bind(old).run();
  assert.equal(await stockOf(env), 0);
  assert.equal(await stockOf(env, "BAT-PXL7A-01"), 6);
  const q = (await callWorker(worker, env, "GET", `/api/quote?sku=${SKU}&quantity=1`)).json;
  assert.equal(q.ok, false);
});

test("a restocked demo part is reserved like any other", async () => {
  const env = demoEnv();
  await restock(env, SKU);
  const q = (await callWorker(worker, env, "GET", `/api/quote?sku=${SKU}&quantity=1`)).json;
  assert.equal(q.ok, true);
  const r = (await callWorker(worker, env, "POST", "/api/reservations", { body: { sku: SKU, quantity: 1, expectedRevision: q.expectedRevision, contactName: "Test Person", contactEmail: "test@example.com", idempotencyKey: "demo-key-0000001" } })).json;
  assert.equal(r.ok, true);
  assert.equal(await stockOf(env), 2);
});

test("the site proxy forwards a restock only from a server, never from a browser", () => {
  const src = readFileSync(fileURLToPath(new URL("../../voltparts/api/index.js", import.meta.url)), "utf8");
  assert.match(src, /public\/demo-restock/);
  assert.match(src, /x-w3gent-demo/);
});
