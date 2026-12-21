// Plan 7: what a provider lets people watch (public), and watches started from another site's
// window (W3GENT's start_watch), plus the Plan 6 minors folded into the watch routes.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, S1, callWorker } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed, BASE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const MENDWELL = "https://mendwell-agentic.vercel.app";
const start = (over = {}) => ({ provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300, requestedBy: MENDWELL, ...over });
const pub = (e, origin, headers = {}) => callWorker(worker, e, "GET", "/public/watchable?origin=" + encodeURIComponent(origin), { headers });

async function fresh(state = {}, envOver = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0), ...state };
  serve(s);
  const e = env(envOver);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return { e, s };
}

test("the public list shows only declared watchable feeds, with numeric fields and allowed cadences", async () => {
  const { e } = await fresh();
  const r = await pub(e, BASE);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.provider, { name: "VoltParts", origin: BASE });
  assert.equal(r.json.feeds.length, 1);
  const f = r.json.feeds[0];
  assert.equal(f.actionName, "get_part_availability");
  assert.equal(f.itemKey, "sku");
  assert.ok(f.fields.includes("stock"));
  assert.ok(f.fields.every((n) => ["stock", "price", "revision"].includes(n)), "only numeric safe fields");
  assert.deepEqual(f.cadences, [60, 300, 900, 3600]);
  assert.equal(f.followupAction, "reserve_part");
  assert.equal(JSON.stringify(r.json).includes("availability.json"), false, "no feed URL");
  assert.match(r.headers.get("cache-control") || "", /private, max-age=300/);
});

test("the public list refuses a non-origin and answers feeds [] for a site with no declaration", async () => {
  const { e, s } = await fresh();
  assert.equal((await pub(e, BASE + "/path")).json.reason, "invalid_origin");
  assert.equal((await pub(e, "http://example.com")).status, 400);
  s.decl = null;
  const none = await pub(e, BASE);
  assert.equal(none.status, 200);
  assert.deepEqual(none.json.feeds, []);
  s.decl = "{not json";
  const bad = await pub(e, BASE);
  assert.deepEqual(bad.json.feeds, []);
  assert.equal(bad.json.basis, "declaration_invalid");
  s.decl = 503;
  assert.equal((await pub(e, BASE)).json.reason, "declaration_unavailable");
});

test("the public list is limited per IP", async () => {
  const { e } = await fresh({}, { IP_WATCHABLE_READS_DAY: "2" });
  const ip = { "x-client-ip": "203.0.113.9" };
  assert.equal((await pub(e, BASE, ip)).status, 200);
  assert.equal((await pub(e, BASE, ip)).status, 200);
  const third = await pub(e, BASE, ip);
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "rate_limited");
  assert.equal((await pub(e, BASE, { "x-client-ip": "203.0.113.10" })).status, 200, "another IP has its own allowance");
});

test("an external draft reads the declaration and the feed and needs no capability record", async () => {
  const { e, s } = await fresh();
  const r = await call(e, "POST", "/watches/external/draft", { body: start() });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.draft.provider.name, "VoltParts");
  assert.equal(r.json.draft.current.value, 0);
  assert.equal(r.json.draft.trueNow, false);
  assert.equal(r.json.draft.followupAction, "reserve_part");
  assert.equal(s.feedRequests, 1);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 0);
});

test("an external start links to the workspace's site and capability when they exist, and is unlinked otherwise", async () => {
  const { e } = await fresh();
  const unlinked = await call(e, "POST", "/watches/external", { body: start() });
  assert.equal(unlinked.status, 200, unlinked.text);
  assert.equal(unlinked.json.watch.siteId, null);
  assert.equal(unlinked.json.watch.capabilityId, null);
  assert.equal(unlinked.json.watch.status, "active");
  const { site, caps } = await siteWithCapabilities(e);
  const linked = await call(e, "POST", "/watches/external", { body: start({ value: 2 }) });
  assert.equal(linked.json.watch.siteId, site.id);
  assert.equal(linked.json.watch.capabilityId, caps.get_part_availability.id);
  const act = (await call(e, "GET", "/activity")).json.items.find((a) => a.kind === "watch.activated");
  assert.equal(act.detail.via, "mendwell-agentic.vercel.app");
});

test("starting the same watch twice returns the first with existing true", async () => {
  const { e } = await fresh();
  const a = await call(e, "POST", "/watches/external", { body: start() });
  const b = await call(e, "POST", "/watches/external", { body: start({ requestedBy: "https://voltparts-agentic.vercel.app" }) });
  assert.equal(b.status, 200, b.text);
  assert.equal(b.json.existing, true);
  assert.equal(b.json.watch.id, a.json.watch.id);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 1);
});

test("requestedBy must be an exact origin and is stored and shown as a host", async () => {
  const { e } = await fresh();
  // Left out is allowed since differentiator 5 (a button link): watch-link.test.mjs.
  for (const requestedBy of ["", "mendwell", MENDWELL + "/x", "javascript:alert(1)"]) {
    const r = await call(e, "POST", "/watches/external", { body: start({ requestedBy }) });
    assert.equal(r.status, 400, String(requestedBy));
    assert.equal(r.json.reason, "invalid_watch");
  }
  assert.equal((await call(e, "POST", "/watches/external", { body: { ...start(), feedUrl: "https://evil.test/f.json" } })).status, 400, "unknown keys are refused");
  const ok = await call(e, "POST", "/watches/external", { body: start() });
  assert.equal(ok.json.watch.requestedBy, "mendwell-agentic.vercel.app");
  assert.equal((await call(e, "GET", "/watches")).json.watches[0].requestedBy, "mendwell-agentic.vercel.app");
});

test("a provider on a private address is refused before any fetch", async () => {
  const { e, s } = await fresh();
  const before = s.requests || 0;
  for (const provider of ["https://10.0.0.1", "https://127.0.0.1", "https://[::1]"]) {
    const r = await call(e, "POST", "/watches/external/draft", { body: start({ provider }) });
    assert.notEqual(r.status, 200, provider);
  }
  assert.equal(s.requests || 0, before, "nothing was fetched");
  assert.equal((await call(e, "POST", "/watches/external/draft", { body: start({ provider: "http://voltparts-agentic.vercel.app" }) })).json.reason, "invalid_watch");
});

test("an external start picks the only watchable action, or the one the caller names", async () => {
  const { e } = await fresh();
  assert.equal((await call(e, "POST", "/watches/external/draft", { body: start({ actionName: "get_part_availability" }) })).status, 200);
  const r = await call(e, "POST", "/watches/external/draft", { body: start({ actionName: "reserve_part" }) });
  assert.equal(r.json.reason, "not_watchable");
});

test("drafts have a daily limit", async () => {
  const { e } = await fresh({}, { WS_WATCH_DRAFTS_DAY: "2" });
  assert.equal((await call(e, "POST", "/watches/external/draft", { body: start() })).status, 200);
  assert.equal((await call(e, "POST", "/watches/external/draft", { body: start() })).status, 200);
  const third = await call(e, "POST", "/watches/external/draft", { body: start() });
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "rate_limited");
});

test("an invalid create doesn't use the allowance", async () => {
  const { e } = await fresh({}, { WS_WATCH_WRITES_DAY: "1" });
  const { caps } = await siteWithCapabilities(e);
  const body = { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60 };
  assert.equal((await call(e, "POST", "/watches", { body: { ...body, op: "contains" } })).status, 400);
  assert.equal((await call(e, "POST", "/watches", { body: { ...body, itemValue: "NOPE" } })).status, 422);
  assert.equal((await call(e, "POST", "/watches", { body })).status, 200, "the refused tries didn't count");
});

test("pause, resume and delete count toward the daily writes", async () => {
  const { e } = await fresh({}, { WS_WATCH_WRITES_DAY: "3" });
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  assert.equal((await call(e, "POST", `/watches/${w.id}/pause`)).status, 200);
  assert.equal((await call(e, "POST", `/watches/${w.id}/resume`)).status, 200);
  const del = await call(e, "DELETE", `/watches/${w.id}`);
  assert.equal(del.status, 429, "the fourth write today is refused");
  assert.equal(del.json.reason, "rate_limited");
});

test("a no-op pause records nothing", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  await call(e, "POST", `/watches/${w.id}/resume`);
  await call(e, "POST", `/watches/${w.id}/pause`);
  await call(e, "POST", `/watches/${w.id}/pause`);
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  assert.equal(kinds.filter((k) => k === "watch.resumed").length, 0, "resuming an active watch is a no-op");
  assert.equal(kinds.filter((k) => k === "watch.paused").length, 1);
});

test("one event can be read by id", async () => {
  const { e } = await fresh();
  const w = (await call(e, "POST", "/watches/external", { body: start() })).json.watch;
  const id = "wev_" + "a1".repeat(6);
  await e.DB.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) SELECT ?, ?, workspace_id, 3, '7', NULL, 'rev:7', ? FROM watches WHERE id=?").bind(id, w.id, new Date().toISOString(), w.id).run();
  const r = await call(e, "GET", `/watches/${w.id}/events/${id}`);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.event.id, id);
  assert.equal(r.json.event.observed, 3);
  assert.equal(r.json.event.latestAttempt, null);
  assert.equal(r.json.watch.id, w.id);
  assert.equal((await call(e, "GET", `/watches/${w.id}/events/wev_${"0".repeat(12)}`)).status, 404);
});

test("an external watch with no cadence is checked as often as the provider allows", async () => {
  const { e } = await fresh();
  const { cadence: _omit, ...noCadence } = start();
  const r = await call(e, "POST", "/watches/external/draft", { body: noCadence });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.draft.cadence, 60, "VoltParts allows every minute");
  const made = await call(e, "POST", "/watches/external", { body: noCadence });
  assert.equal(made.json.watch.cadence, 60, made.text);
  const decl = structuredClone(VOLT_DECL);
  for (const c of Object.values(decl.capabilities)) if (c.watch) c.watch.min_poll_interval_seconds = 600;
  const slow = await fresh({ decl });
  const r2 = await call(slow.e, "POST", "/watches/external/draft", { body: noCadence });
  assert.equal(r2.json.draft.cadence, 900, "the first allowed cadence at or above the provider's minimum");
  assert.equal((await call(e, "POST", "/watches/external/draft", { body: start({ cadence: 7 }) })).status, 422, "a wrong cadence is still refused");
});
