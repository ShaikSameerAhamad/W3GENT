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

const FEED = "https://voltparts-agentic.vercel.app/api/public/availability.json";
const ORIGIN_ = "https://voltparts-agentic.vercel.app";
const feedBody = { revision: 6, items: [{ sku: "BAT-1", stock: 9, price: 1390, revision: 3, note: "a" }, { sku: "BAT-2", stock: 0, price: 1250, revision: 3, note: "a" }] };
const check = (e, site, url) => call(e, "POST", `/sites/${site.id}/kit/feed`, { body: { url } });

test("the feed check reads the site's own feed and offers keys and numeric fields", async () => {
  const { e, s, site } = await setup({ verified: false });
  s.extra = { [FEED]: () => new Response(JSON.stringify(feedBody), { status: 200 }) };
  assert.deepEqual((await check(e, site, FEED)).json, { ok: true, items: 2, keys: ["sku"], numericFields: ["stock", "price", "revision"] });
});

test("a feed elsewhere, a web page or a missing file is refused", async () => {
  const { e, s, site } = await setup({ verified: false });
  let asked = 0;
  s.extra = { "https://other.example/feed.json": () => (asked++, new Response("[]")), [FEED]: () => new Response("<html></html>", { status: 200 }) };
  assert.equal((await check(e, site, "https://other.example/feed.json")).json.reason, "off_origin");
  assert.equal(asked, 0);
  assert.equal((await check(e, site, "not a url")).json.reason, "off_origin");
  assert.equal((await check(e, site, FEED)).json.reason, "not_a_feed");
  assert.equal((await check(e, site, ORIGIN_ + "/none.json")).json.reason, "not_found");
});

test("the 21st feed check of a day is refused", async () => {
  const { e, site } = await setup({ verified: false });
  for (let i = 0; i < 20; i++) assert.equal((await check(e, site, ORIGIN_ + "/x.json")).status, 200);
  assert.equal((await check(e, site, ORIGIN_ + "/x.json")).status, 429);
});

test("a declaration is validated with the parser shares use", async () => {
  const { e, site } = await setup({ verified: false });
  const decl = (over = {}, provider = {}) => ({
    version: "w3gent.capabilities/v1",
    provider: { name: "VoltParts", origin: ORIGIN_, network_url: NET, ...provider },
    capabilities: [{ action_name: "get_part_availability", effect: "read", reuse: "read", ...over }],
  });
  const validate = async (declaration) => (await call(e, "POST", `/sites/${site.id}/kit/validate`, { body: { declaration } })).json;
  assert.deepEqual(await validate(decl()), { ok: true });
  assert.deepEqual(await validate(decl({ reuse: "write" })), { ok: false, reason: "write_reuse_on_read" });
  assert.deepEqual(await validate(decl({}, { origin: "https://other.example", network_url: "https://other.example/n" })), { ok: false, reason: "other_site" });
  assert.deepEqual(await validate("nonsense"), { ok: false, reason: "shape" });
});
