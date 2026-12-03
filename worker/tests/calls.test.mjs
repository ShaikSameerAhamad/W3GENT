// O2 Task 3: calls through W3GENT as daily totals, and the one owner analytics answer that Overview,
// Waiting, Callers and the public dashboard read.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { countCall } from "../src/calls.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, verify, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";
import { seedWatch } from "./owner-helpers.mjs";

afterEach(restoreFetch);
const ARGS = { sku: "BAT-PXL7A-01", quantity: 1 };
const TEST_PAGE = "https://w3gent-embed-test.vercel.app";
const W3 = "w3gent.vercel.app";
const today = () => new Date().toISOString().slice(0, 10);
const dayAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

async function owner(envOver = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0) };
  serve(s);
  const e = env(envOver);
  const { site, caps } = await siteWithCapabilities(e);
  assert.equal(await verify(e, s, site), "verified");
  const readShare = (await call(e, "POST", `/capabilities/${caps.get_part_availability.id}/shares`, { body: { embedOrigins: "*", args: ARGS } })).json.share;
  const writeShare = (await call(e, "POST", `/capabilities/${caps.reserve_part.id}/shares`, { body: { embedOrigins: [TEST_PAGE], args: ARGS } })).json.share;
  return { e, s, site, caps, readShare, writeShare };
}
const ev = (e, token, kind, via) => callWorker(worker, e, "POST", `/embeds/${token}/events`, { body: { kind, ...(via ? { via } : {}) }, headers: { "x-client-ip": String(Math.random()) } });
const totals = (e) => e.DB.raw.prepare("SELECT caller, action_name, channel, outcome, n, base FROM call_totals ORDER BY action_name, channel, outcome").all().map((r) => ({ ...r }));
const analytics = async (e, site, days = 7, secret = S1) => call(e, "GET", `/sites/${site.id}/analytics?days=${days}`, { secret });

test("an embed read run counts one ok call for the share's base, caller w3gent.vercel.app, channel embed", async () => {
  const { e, readShare } = await owner();
  assert.equal((await ev(e, readShare.token, "read_ran")).status, 200);
  assert.deepEqual(totals(e), [{ caller: W3, action_name: "get_part_availability", channel: "embed", outcome: "ok", n: 1, base: BASE }]);
  await ev(e, readShare.token, "read_ran", "link");
  await ev(e, readShare.token, "read_ran", "link");
  assert.equal(totals(e).find((t) => t.channel === "link").n, 2);
  assert.equal((await ev(e, readShare.token, "read_ran", "elsewhere")).status, 400);
});

test("write outcomes count from embeds, share links and alerts; failed attempts and watch starts don't", async () => {
  const { e, caps, writeShare } = await owner();
  await ev(e, writeShare.token, "write_opened");
  await ev(e, writeShare.token, "confirmed");
  await ev(e, writeShare.token, "cancelled", "link");
  await ev(e, writeShare.token, "unknown");
  const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60 } })).json.watch;
  const ws = e.DB.raw.prepare("SELECT workspace_id FROM watches").get().workspace_id;
  e.DB.raw.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) VALUES(?,?,?,?,?,?,?,?)").run("wev_aaaaaaaaaaaa", w.id, ws, 2, "7", null, "k1", new Date().toISOString());
  await call(e, "POST", "/action-attempts", { body: { watchEventId: "wev_aaaaaaaaaaaa", status: "failed" } });
  await call(e, "POST", "/action-attempts", { body: { watchEventId: "wev_aaaaaaaaaaaa", status: "confirmed", providerReference: "VP-1" } });
  // A full-page share's attempt is already counted by its event: not twice.
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  await call(e, "POST", "/action-attempts", { secret: S2, body: { shareToken: writeShare.token, status: "confirmed", providerReference: "VP-2" } });
  assert.deepEqual(
    totals(e).map((t) => [t.channel, t.outcome, t.n]),
    [
      ["alert", "confirmed", 1],
      ["embed", "confirmed", 1],
      ["embed", "unknown", 1],
      ["link", "cancelled", 1],
    ],
  );
});

test("read_ran on a write share is invalid_event", async () => {
  const { e, writeShare } = await owner();
  const r = await ev(e, writeShare.token, "read_ran");
  assert.equal(r.status, 400);
  assert.equal(r.json.reason, "invalid_event");
});

test("analytics needs a verified site and answers the exact shape", async () => {
  const { e, site, readShare } = await owner({ CALLS_COUNTING_SINCE: "2026-12-01" });
  for (let i = 0; i < 4; i++) await ev(e, readShare.token, "read_ran");
  const r = await analytics(e, site);
  assert.equal(r.status, 200, r.text);
  const a = r.json;
  assert.deepEqual(Object.keys(a).sort(), ["alerts", "base", "calls", "countingSince", "days", "events", "generatedAt", "ok", "waiting"]);
  assert.equal(a.base, BASE);
  assert.equal(a.days, 7);
  assert.equal(a.countingSince, "2026-12-01");
  assert.equal(a.calls.total, 4);
  assert.equal(a.calls.previousTotal, 0);
  assert.deepEqual(a.calls.callers, [
    { caller: W3, label: "W3GENT", source: "w3gent", calls: 4, lastSeen: today(), channels: { embed: 4, link: 0, alert: 0 }, actions: [{ actionName: "get_part_availability", calls: 4, confirmed: 0, cancelled: 0, unknown: 0 }] },
  ]);
  assert.deepEqual(a.calls.other, { calls: 0, callers: 0 });
  assert.deepEqual(Object.keys(a.waiting).sort(), ["hiddenItems", "items", "joinedToday", "rootOnly", "watching"]);
  assert.deepEqual(a.alerts, { alerts: null, receipts: null });
  assert.ok(Array.isArray(a.events));
  // Not verified: refused.
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  const other = await call(e, "POST", "/sites", { secret: S2, body: { networkUrl: BASE + "/parts_supply", source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot: { name: "parts_supply", agents: [], edges: [] } } });
  const refused = await analytics(e, other.json.site, 7, S2);
  assert.equal(refused.status, 403);
  assert.equal(refused.json.reason, "not_verified");
  assert.equal((await analytics(e, site, 5)).json.days, 7, "days other than 1, 7 or 30 become 7");
});

test("callers under 3 calls fold into other, totals always include them", async () => {
  const { e, site, readShare } = await owner();
  await ev(e, readShare.token, "read_ran");
  await countCall(e.DB, { base: BASE, caller: "fixit-search.example", actionName: "get_part_availability", channel: "hook", outcome: "ok" }, new Date().toISOString());
  for (let i = 0; i < 3; i++) await countCall(e.DB, { base: BASE, caller: "mendwell-agentic.vercel.app", actionName: "get_part_availability", channel: "hook", outcome: "ok" }, new Date().toISOString());
  const a = (await analytics(e, site)).json;
  assert.equal(a.calls.total, 5);
  assert.deepEqual(a.calls.callers.map((c) => c.caller), ["mendwell-agentic.vercel.app"]);
  assert.deepEqual(a.calls.other, { calls: 2, callers: 2 });
  assert.ok(a.calls.byDay.at(-1).parts.some((p) => p.caller === "other" && p.n === 2));
  assert.ok(!JSON.stringify(a).includes("fixit-search"));
});

test("previousTotal covers the same length just before; byDay has one entry per day", async () => {
  const { e, site } = await owner();
  const add = (day, n) => e.DB.raw.prepare("INSERT INTO call_totals(base, day, caller, action_name, channel, outcome, n) VALUES(?,?,?,?,?,?,?)").run(BASE, day, W3, "get_part_availability", "embed", "ok", n);
  add(today(), 5);
  add(dayAgo(6), 2);
  add(dayAgo(7), 3);
  add(dayAgo(13), 4);
  add(dayAgo(14), 100);
  const a = (await analytics(e, site)).json;
  assert.equal(a.calls.total, 7);
  assert.equal(a.calls.previousTotal, 7);
  assert.equal(a.calls.byDay.length, 7);
  assert.equal(a.calls.byDay[0].day, dayAgo(6));
  assert.equal(a.calls.byDay[6].day, today());
  assert.equal((await analytics(e, site, 1)).json.calls.byDay.length, 1);
  assert.equal((await analytics(e, site, 30)).json.calls.byDay.length, 30);
  assert.equal((await analytics(e, site, 30)).json.calls.total, 114);
});

test("alerts and receipts are 30 days, across workspaces, null under 3", async () => {
  const { e, site } = await owner();
  const now = Date.now();
  let k = 0;
  const alert = (ws, ageDays, confirmed) => {
    const wid = seedWatch(e, { ws });
    const eid = "wev_" + String(++k).padStart(12, "0");
    e.DB.raw.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, dedupe_key, created_at) VALUES(?,?,?,?,?,?)").run(eid, wid, ws, 1, eid, new Date(now - ageDays * 86400000).toISOString());
    if (confirmed) e.DB.raw.prepare("INSERT INTO action_attempts(id, workspace_id, watch_event_id, origin, action_name, status, created_at) VALUES(?,?,?,?,?,?,?)").run("att_" + String(k).padStart(12, "0"), ws, eid, BASE, "reserve_part", "confirmed", new Date().toISOString());
  };
  alert("ws_a", 1, true);
  alert("ws_b", 2, false);
  assert.deepEqual((await analytics(e, site)).json.alerts, { alerts: null, receipts: null });
  alert("ws_c", 3, true);
  alert("ws_d", 40, true);
  assert.deepEqual((await analytics(e, site)).json.alerts, { alerts: 3, receipts: null });
  alert("ws_e", 4, true);
  assert.deepEqual((await analytics(e, site, 1)).json.alerts, { alerts: 4, receipts: 3 });
});

test("a sub-path site answers rootOnly with null waiting counts", async () => {
  const s = { decl: VOLT_DECL, feed: feed(0) };
  serve(s);
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const site = (await call(e, "POST", "/sites", { body: { networkUrl: BASE + "/project/parts_supply", source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot: { name: "parts_supply", agents: [], edges: [] } } })).json.site;
  const real = globalThis.fetch;
  globalThis.fetch = async (u, i) => (String(u) === BASE + "/project/.well-known/w3gent-verify.txt" ? new Response(s.code ?? "", { status: s.code ? 200 : 404 }) : real(u, i));
  assert.equal(await verify(e, s, site), "verified");
  for (let i = 0; i < 3; i++) seedWatch(e, { ws: "ws_" + i });
  const a = (await analytics(e, site)).json;
  assert.deepEqual(a.waiting, { rootOnly: true, watching: null, joinedToday: null, items: [], hiddenItems: 0 });
  assert.deepEqual(a.alerts, { alerts: null, receipts: null });
  assert.equal(a.base, BASE + "/project");
});

test("two workspaces that verified the same base see the same numbers", async () => {
  const { e, s, site, readShare } = await owner();
  for (let i = 0; i < 3; i++) await ev(e, readShare.token, "read_ran");
  for (let i = 0; i < 3; i++) seedWatch(e, { ws: "ws_w" + i });
  const second = await siteWithCapabilities(e, { secret: S2 });
  assert.equal(await verify(e, s, second.site, S2), "verified");
  const a1 = (await analytics(e, site)).json;
  const a2 = (await analytics(e, second.site, 7, S2)).json;
  delete a1.generatedAt;
  delete a2.generatedAt;
  assert.deepEqual(a2, a1);
  assert.equal(a1.waiting.watching, 3);
  assert.equal(a1.calls.total, 3);
});

test("a caller's third call records one new_caller event; W3GENT's own calls never do", async () => {
  const { e, site, readShare } = await owner();
  for (let i = 0; i < 4; i++) await ev(e, readShare.token, "read_ran");
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM site_events").get().n, 0);
  const other = { base: BASE, caller: "mendwell-agentic.vercel.app", actionName: "get_part_availability", channel: "link", outcome: "ok" };
  for (let i = 0; i < 2; i++) await countCall(e.DB, other, new Date().toISOString());
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM site_events").get().n, 0);
  for (let i = 0; i < 2; i++) await countCall(e.DB, other, new Date().toISOString());
  const rows = e.DB.raw.prepare("SELECT kind, detail FROM site_events").all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "new_caller");
  assert.deepEqual(JSON.parse(rows[0].detail), { caller: other.caller });
  const events = (await analytics(e, site)).json.events;
  assert.equal(events.length, 1);
  assert.deepEqual(Object.keys(events[0]).sort(), ["at", "detail", "kind"]);
});

test("the public dashboard carries the analytics and never workspace ids, share tokens or watch ids", async () => {
  const { e, site, readShare, writeShare } = await owner();
  for (let i = 0; i < 3; i++) await ev(e, readShare.token, "read_ran");
  const wids = [0, 1, 2].map((i) => seedWatch(e, { ws: "ws_secret" + i }));
  const url = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url;
  const r = await callWorker(worker, e, "GET", "/public/dashboards/" + url.slice(3));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.analytics.calls.total, 3);
  assert.equal(r.json.analytics.days, 7);
  assert.equal(r.json.analytics.waiting.watching, 3);
  assert.equal(r.json.analytics.events, undefined, "site events are the owner's own notes");
  for (const secret of [readShare.token, writeShare.token, ...wids, "ws_secret", site.id, e.DB.raw.prepare("SELECT id FROM workspaces").get().id]) assert.ok(!r.text.includes(secret), secret);
});
