import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { env, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const body = (caps, over = {}) => ({ capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60, ...over });

async function setup(state = {}, envOver = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0), ...state };
  serve(s);
  const e = env(envOver);
  const { site, caps } = await siteWithCapabilities(e);
  return { e, s, site, caps };
}

test("a draft reads the feed and says whether it is true now, and changes nothing", async () => {
  const { e, s, caps } = await setup();
  const r = await call(e, "POST", "/watches/draft", { body: body(caps) });
  assert.equal(r.status, 200, r.text);
  const d = r.json.draft;
  assert.deepEqual(d.provider, { name: "VoltParts", origin: "https://voltparts-agentic.vercel.app" });
  assert.equal(d.item, "BAT-PXL7A-01");
  assert.deepEqual(d.current, { value: 0, revision: "4", sourceTime: "2026-11-25T05:19:23.285Z" });
  assert.equal(d.trueNow, false);
  assert.equal(d.followupAction, "reserve_part");
  assert.deepEqual(d.describe, { title: "VoltParts: BAT-PXL7A-01 stock > 0", condition: "stock > 0" });
  assert.equal(s.feedRequests, 1);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 0);
  s.feed = feed(3);
  assert.equal((await call(e, "POST", "/watches/draft", { body: body(caps) })).json.draft.trueNow, true);
});

test("activation stores the baseline and never alerts for a condition already true", async () => {
  const { e, s, caps } = await setup({ feed: feed(3) });
  const r = await call(e, "POST", "/watches", { body: body(caps) });
  assert.equal(r.status, 200, r.text);
  const w = r.json.watch;
  assert.match(w.id, /^wat_[0-9a-f]{12}$/);
  assert.equal(w.status, "active");
  assert.equal(w.lastMatch, true);
  assert.equal(w.lastValue, 3);
  assert.equal(w.lastRevision, "4");
  assert.equal(w.feedUrl, "https://voltparts-agentic.vercel.app/api/public/availability.json");
  assert.equal(w.followupAction, "reserve_part");
  assert.equal(w.stale, false);
  assert.ok(Date.parse(w.dueAt) > Date.parse(w.createdAt));
  const detail = (await call(e, "GET", `/watches/${w.id}`)).json;
  assert.deepEqual(detail.events, [], "no event at activation, even though it is true");
  assert.ok((await call(e, "GET", "/activity")).json.items.some((a) => a.kind === "watch.activated"));
  void s;
});

test("no watch block, an undeclared capability, an unknown item, a non-numeric field or a too-short cadence are refused with their reasons", async () => {
  const { e, s, caps } = await setup();
  const reason = async (over) => (await call(e, "POST", "/watches/draft", { body: body(caps, over) })).json.reason;
  assert.equal(await reason({ capabilityId: caps.reserve_part.id }), "not_watchable");
  assert.equal(await reason({ capabilityId: caps.get_parts_catalog.id }), "not_watchable");
  assert.equal(await reason({ itemValue: "NOPE" }), "item_not_found");
  assert.equal(await reason({ field: "deviceId" }), "field_not_watchable");
  assert.equal(await reason({ op: "contains" }), "invalid_watch");
  assert.equal(await reason({ cadence: 120 }), "cadence_too_short");
  const slow = clone(VOLT_DECL);
  slow.capabilities[0].watch.min_poll_interval_seconds = 300;
  s.decl = slow;
  assert.equal(await reason({ cadence: 60 }), "cadence_too_short");
  s.decl = clone(VOLT_DECL);
  delete s.decl.capabilities[0].watch;
  assert.equal(await reason({}), "not_watchable", "the provider removed its feed since the capability was read");
  s.decl = VOLT_DECL;
  s.feed = 503;
  assert.equal(await reason({}), "feed_unavailable");
  assert.equal((await call(e, "POST", "/watches/draft", { body: body(caps, { capabilityId: "cap_000000000000" }) })).status, 404);
});

test("the feed URL comes from the declaration, never from the request", async () => {
  const { e, caps } = await setup();
  const r = await call(e, "POST", "/watches", { body: { ...body(caps), feedUrl: "https://evil.test/feed.json" } });
  assert.equal(r.status, 400, "unknown fields are refused");
  assert.equal(r.json.reason, "invalid_watch");
  const ok = (await call(e, "POST", "/watches", { body: body(caps) })).json.watch;
  assert.equal(ok.feedUrl, "https://voltparts-agentic.vercel.app/api/public/availability.json");
});

test("pause, resume, delete and seen; another workspace gets 404", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: body(caps) })).json.watch;
  assert.equal((await call(e, "POST", `/watches/${w.id}/pause`)).json.watch.status, "paused");
  const resumed = (await call(e, "POST", `/watches/${w.id}/resume`)).json.watch;
  assert.equal(resumed.status, "active");
  assert.ok(Date.parse(resumed.dueAt) <= Date.now() + 1000, "resume makes it due now");
  await e.DB.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) VALUES(?,?,?,?,?,?,?,?)")
    .bind("wev_aaaaaaaaaaaa", w.id, (await e.DB.prepare("SELECT workspace_id FROM watches WHERE id=?").bind(w.id).first()).workspace_id, 3, "5", null, "rev:5", new Date().toISOString())
    .run();
  assert.equal((await call(e, "GET", "/watches")).json.unread, 1);
  assert.equal((await call(e, "POST", `/watches/${w.id}/events/wev_aaaaaaaaaaaa/seen`)).status, 200);
  assert.equal((await call(e, "GET", "/watches")).json.unread, 0);
  assert.ok((await call(e, "GET", `/watches/${w.id}`)).json.events[0].seenAt);
  await call(e, "POST", "/workspace/ensure", { secret: S2 });
  for (const [m, p] of [["GET", `/watches/${w.id}`], ["POST", `/watches/${w.id}/pause`], ["DELETE", `/watches/${w.id}`], ["POST", `/watches/${w.id}/events/wev_aaaaaaaaaaaa/seen`]]) {
    assert.equal((await call(e, m, p, { secret: S2 })).status, 404, m + " " + p);
  }
  assert.equal((await call(e, "DELETE", `/watches/${w.id}`)).status, 200);
  assert.equal((await call(e, "GET", `/watches/${w.id}`)).status, 404);
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM watch_events").first()).n), 0);
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  for (const k of ["watch.paused", "watch.resumed", "watch.deleted"]) assert.ok(kinds.includes(k), k);
});

test("limits apply", async () => {
  const { e, caps } = await setup({}, { WS_MAX_WATCHES: "1", WS_WATCH_WRITES_DAY: "2" });
  assert.equal((await call(e, "POST", "/watches", { body: body(caps) })).status, 200);
  const second = await call(e, "POST", "/watches", { body: body(caps) });
  assert.equal(second.status, 409);
  assert.equal(second.json.reason, "too_many_watches");
  // A refused create uses no allowance (Plan 7); the second real write today is the limit.
  const w = (await call(e, "GET", "/watches")).json.watches[0];
  assert.equal((await call(e, "POST", `/watches/${w.id}/pause`)).status, 200);
  assert.equal((await call(e, "POST", `/watches/${w.id}/resume`)).status, 429);
});

test("removing the site or forgetting the workspace deletes watches and events", async () => {
  const { e, site, caps } = await setup();
  await call(e, "POST", "/watches", { body: body(caps) });
  await call(e, "DELETE", `/sites/${site.id}`);
  assert.equal((await call(e, "GET", "/watches")).json.watches.length, 0);
  const again = await siteWithCapabilities(e);
  await call(e, "POST", "/watches", { body: body(again.caps) });
  await call(e, "POST", "/workspace/forget");
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM watches").first()).n), 0);
  void S1;
});
