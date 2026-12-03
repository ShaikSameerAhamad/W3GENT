// Differentiator 5: "test my feed" and the field lookup behind the generator. Public, per-IP
// limited, through the safe fetch only, and never answering with a feed's values.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker } from "./helpers.mjs";
import { serve, restoreFetch, BASE, VOLT_DECL, feed, FEED_URL } from "./reuse-helpers.mjs";
import { checkWatchable } from "../src/watchable-check.js";

afterEach(restoreFetch);
const check = (e, origin, headers = {}) => callWorker(worker, e, "GET", "/public/watchable-check?origin=" + encodeURIComponent(origin), { headers });
const fields = (e, url, headers = {}) => callWorker(worker, e, "GET", "/public/feed-fields?url=" + encodeURIComponent(url), { headers });
const up = (state = {}) => {
  const s = { decl: VOLT_DECL, feed: feed(7), ...state };
  serve(s);
  return s;
};
const failed = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);

test("a good provider passes every check, without any feed value in the answer", async () => {
  up();
  const r = await check(env(), BASE);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.ok, true);
  assert.deepEqual(r.json.checks.map((c) => c.id), ["declaration", "provider", "watch", "feed", "cors", "shape", "keys", "numbers"]);
  assert.equal(failed(r.json).length, 0);
  assert.equal(r.text.includes("BAT-PXL7A-01"), false);
  assert.equal(r.text.includes("1250"), false);
});

test("each problem fails its own check, with a fix, and stops there", async () => {
  const cases = [
    [{ decl: null }, "declaration"],
    [{ decl: "{no" }, "declaration"],
    [{ decl: { ...VOLT_DECL, capabilities: [] } }, "watch"],
    [{ feed: 503 }, "feed"],
    [{ feed: "{no" }, "shape"],
    [{ feed: { items: [] } }, "shape"],
    [{ feed: { items: [{ sku: "A", stock: 1 }, { sku: "A", stock: 2 }] } }, "keys"],
    [{ feed: { items: [{ stock: 1 }] } }, "keys"],
    [{ feed: { items: [{ sku: "A", stock: "3", price: 1, revision: 1 }] } }, "numbers"],
    [{ feed: { items: [{ sku: "A", price: 1, revision: 1 }] } }, "numbers"],
  ];
  for (const [state, id] of cases) {
    up(state);
    const r = (await check(env(), BASE)).json;
    assert.equal(r.ok, false, id);
    assert.deepEqual(failed(r), [id], JSON.stringify(state));
    assert.equal(r.checks.at(-1).id, id);
    assert.ok(r.checks.at(-1).fix, id);
  }
});

test("a feed without CORS * fails, and another origin's declaration fails", async () => {
  const body = (decl, headers) => async (url) => (String(url).endsWith("w3gent.json") ? new Response(JSON.stringify(decl)) : new Response(JSON.stringify(feed(1)), { headers }));
  const noCors = await checkWatchable(BASE, { fetchImpl: body(VOLT_DECL, {}) });
  assert.deepEqual(failed(noCors), ["cors"]);
  const other = await checkWatchable("https://other.example", { fetchImpl: body(VOLT_DECL, {}) });
  assert.deepEqual(failed(other), ["provider"]);
});

test("the routes refuse private and non-origin addresses and are limited per IP", async () => {
  const s = up();
  assert.equal((await check(env(), "http://example.com")).status, 400);
  assert.equal((await check(env(), BASE + "/x")).json.reason, "invalid_origin");
  const local = await check(env(), "https://169.254.169.254");
  assert.equal(local.json.ok, false);
  assert.equal(s.requests || 0, 0);
  assert.equal((await fields(env(), "https://10.0.0.1/f.json")).json.reason, "unsafe_url");
  const e = env({ IP_WATCHABLE_CHECKS_DAY: "2" });
  const ip = { "x-client-ip": "203.0.113.9" };
  assert.equal((await check(e, BASE, ip)).status, 200);
  assert.equal((await fields(e, FEED_URL, ip)).status, 200);
  assert.equal((await check(e, BASE, ip)).status, 429);
});

test("the field lookup names the keys and numbers, with the existing declaration", async () => {
  up();
  const r = await fields(env(), FEED_URL);
  assert.deepEqual(r.json, { ok: true, items: 2, keys: ["sku"], numericFields: ["stock", "price", "revision"], existing: { status: "found", declaration: VOLT_DECL } });
  up({ decl: null });
  assert.deepEqual((await fields(env(), FEED_URL)).json.existing, { status: "none" });
  up({ decl: "{no" });
  assert.deepEqual((await fields(env(), FEED_URL)).json.existing, { status: "invalid" });
  up({ decl: 503 });
  assert.deepEqual((await fields(env(), FEED_URL)).json.existing, { status: "unavailable" });
  up({ feed: "{no" });
  assert.equal((await fields(env(), FEED_URL)).json.reason, "not_a_feed");
  up({ feed: { version: "https://jsonfeed.org/version/1.1", items: [{ id: "screen", title: "x", _w3gent: { stock: 3 } }] } });
  const jf = (await fields(env(), FEED_URL)).json;
  assert.deepEqual([jf.keys, jf.numericFields], [["id"], ["stock"]]);
});

test("review: an existing file is returned only when W3GENT accepts it, and each other answer is classed right", async () => {
  const bad = { ...VOLT_DECL, capabilities: [{ ...VOLT_DECL.capabilities[0], effect: "Read" }] };
  const cases = [
    [bad, { status: "invalid" }],
    ["<!doctype html><title>app</title>", { status: "none" }],
    [410, { status: "none" }],
    [403, { status: "invalid" }],
    [429, { status: "unavailable" }],
  ];
  for (const [decl, expected] of cases) {
    up({ decl });
    assert.deepEqual((await fields(env(), FEED_URL)).json.existing, expected, String(decl).slice(0, 20));
  }
  up({ feed: 500 });
  assert.deepEqual((await fields(env(), FEED_URL)).json, { ok: false, reason: "unreadable" });
});

test("review: more than three watched actions is said, and each fetch has 5 s", async () => {
  const caps = [1, 2, 3, 4].map((n) => ({ ...VOLT_DECL.capabilities[0], action_name: "read_" + n }));
  up({ decl: { ...VOLT_DECL, capabilities: caps } });
  const r = (await check(env(), BASE)).json;
  assert.equal(r.skipped, 1);
  const src = (await import("node:fs")).readFileSync(new URL("../src/watchable-check.js", import.meta.url), "utf8");
  assert.match(src, /TIMEOUT_MS = 5000/);
});
