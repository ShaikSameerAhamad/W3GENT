// O3: the report key and the kit record.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env, callWorker, S2 } from "./helpers.mjs";
import worker from "../src/index.js";
import { serve, call, addSite, verify, snapshot, NET } from "./owner-helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

async function setup({ verified = true } = {}) {
  const s = {};
  serve(s);
  const e = env();
  const site = await addSite(e);
  if (verified) await verify(e, s, site);
  return { e, s, site };
}
const kit = (e, site, body, secret) => call(e, body ? "POST" : "GET", `/sites/${site.id}/kit`, { ...(body ? { body } : {}), ...(secret ? { secret } : {}) });
const count = (e, table) => e.DB.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const stat = (e, metric) => e.DB.raw.prepare("SELECT SUM(value) AS n FROM product_stats WHERE metric=?").get(metric).n ?? 0;

test("an unverified site gets a kit record and no key", async () => {
  const { e, site } = await setup({ verified: false });
  assert.deepEqual((await kit(e, site)).json, { ok: true, madeAt: null, changed: false, verified: false, key: null, lastReportAt: null });
  const r = await kit(e, site, {});
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.key, null);
  assert.ok(r.json.madeAt);
  assert.equal(count(e, "kits"), 1);
  assert.equal(count(e, "hook_keys"), 0);
});

test("a verified site gets one key, kept until it is replaced", async () => {
  const { e, site } = await setup();
  const first = (await kit(e, site, {})).json.key;
  assert.match(first, /^w3rk_[A-Za-z0-9_-]{43}$/);
  assert.equal((await kit(e, site, {})).json.key, first);
  assert.equal((await kit(e, site)).json.key, first);
  const next = (await kit(e, site, { replaceKey: true })).json.key;
  assert.notEqual(next, first);
  assert.equal(count(e, "hook_keys"), 1);
});

test("another workspace can't read or make the kit", async () => {
  const { e, site } = await setup();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await kit(e, site, undefined, S2)).status, 404);
  assert.equal((await kit(e, site, {}, S2)).status, 404);
});

test("a changed network file marks the kit as changed until it is made again", async () => {
  const { e, site } = await setup();
  await kit(e, site, {});
  await call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "c".repeat(64), snapshot } });
  assert.equal((await kit(e, site)).json.changed, true);
  assert.equal((await kit(e, site, {})).json.changed, false);
});

test("making and downloading the kit are counted", async () => {
  const { e, site } = await setup();
  await kit(e, site, {});
  await kit(e, site, { downloaded: true });
  assert.equal(stat(e, "kit_generated"), 1);
  assert.equal(stat(e, "kit_downloaded"), 1);
});

test("removing the site or forgetting the workspace removes its kit and key", async () => {
  const a = await setup();
  await kit(a.e, a.site, {});
  assert.equal((await call(a.e, "DELETE", `/sites/${a.site.id}`)).status, 200);
  assert.deepEqual([count(a.e, "kits"), count(a.e, "hook_keys")], [0, 0]);
  const b = await setup();
  await kit(b.e, b.site, {});
  assert.equal((await call(b.e, "POST", "/workspace/forget", { body: {} })).status, 200);
  assert.deepEqual([count(b.e, "kits"), count(b.e, "hook_keys")], [0, 0]);
});
