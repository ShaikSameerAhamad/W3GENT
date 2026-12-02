// O2 Task 6: the hourly owner pass — file rechecks of every verified site, site events, waiting
// milestones and at most one owner push per site per day; plus per-site owner alert settings.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { runOwnerPass, recheckVerifiedSites, markDemand, sendOwnerAlerts, ownerAlertBody } from "../src/owner-pass.js";
import { recheckListings } from "../src/listings.js";
import { env, callWorker, S1, S2, S3 } from "./helpers.mjs";
import { MANIFEST, NETWORK, seedWatch, call } from "./owner-helpers.mjs";
import { pushEnv, receiverKeys } from "./push-helpers.mjs";

// A real workspace (by its secret) with one push subscription; returns its id.
let subN = 0;
async function subscribed(e, secret) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  const r = await call(e, "POST", "/push/subscriptions", { secret, body: { endpoint: "https://fcm.googleapis.com/fcm/send/owner" + ++subN, keys: receiverKeys().sub } });
  assert.equal(r.status, 200, r.text);
  const rows = e.DB.raw.prepare("SELECT workspace_id FROM push_subscriptions ORDER BY rowid DESC").all();
  return rows[0].workspace_id;
}
const pushOn = async () => env(await pushEnv());

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const CORS = { "access-control-allow-origin": "*" };
const NOW = "2026-12-02T03:47:00.000Z";
const OLD = "2026-12-01T01:00:00.000Z";
const hoursAgo = (h) => new Date(Date.parse(NOW) - h * 3600000).toISOString();
const PASSING = JSON.stringify(["https", "manifest_found", "manifest_cors", "manifest_valid", "network_found", "network_cors", "network_valid", "front_agent", "two_agents"].map((id) => ({ id, status: "passed", detail: "ok" })));

// Every base answers with VoltParts' files; state.cors[base] = false drops CORS on its manifest.
function web(state = {}) {
  state.reads = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    state.reads.push(u);
    if (state.down?.some((b) => u.startsWith(b))) throw new TypeError("down");
    if (state.extra?.[u]) return state.extra[u](init);
    if (u.endsWith("/agent-manifest.json")) return new Response(state.manifest ?? MANIFEST, { status: 200, headers: state.noCors?.some((b) => u.startsWith(b)) ? {} : CORS });
    if (u.endsWith("/parts_supply.network.json")) return new Response(NETWORK, { status: 200, headers: CORS });
    if (u.startsWith("https://fcm.googleapis.com/")) {
      (state.pushes ||= []).push({ url: u, body: init?.body });
      return new Response("", { status: 201 });
    }
    return new Response("no", { status: 404 });
  };
  return state;
}
let n = 0;
// A site row of a workspace, verified (or not), with a stored check.
function seedSite(e, { ws = "ws_owner", base = "https://a.example", checkedAt = OLD, filesCheck = PASSING, hashes = null, verified = true, alerts = 1, pushedAt = null, verifiedAt = "2026-11-30T00:00:00.000Z", snapshot = { name: "parts_supply", brand: "VoltParts" } } = {}) {
  const id = "site_" + String(++n).padStart(12, "0");
  e.DB.raw.prepare("INSERT OR IGNORE INTO workspaces(id, secret_hash, created_at, last_seen) VALUES(?,?,?,?)").run(ws, "h" + ws, OLD, OLD);
  e.DB.raw
    .prepare("INSERT INTO sites(id, workspace_id, network_url, origin, network_name, source, status, manifest_hash, network_hash, snapshot, fetched_at, files_check, files_checked_at, files_hashes, owner_alerts, owner_pushed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(id, ws, base + "/parts_supply", new URL(base).origin, "parts_supply", "url", "declared", "a".repeat(64), "b".repeat(64), JSON.stringify(snapshot), OLD, filesCheck, checkedAt, hashes, alerts, pushedAt);
  e.DB.raw.prepare("INSERT INTO site_verifications(site_id, workspace_id, base, code, status, created_at, verified_at, found_at) VALUES(?,?,?,?,?,?,?,?)").run(id, ws, base, "w3gent-verify=x", verified ? "verified" : "pending", OLD, verified ? verifiedAt : null, verified ? verifiedAt : null);
  return id;
}
const events = (e, base) => e.DB.raw.prepare("SELECT kind, detail, dedupe FROM site_events WHERE base=? ORDER BY at, rowid").all(base).map((r) => ({ kind: r.kind, detail: JSON.parse(r.detail) }));

test("the pass rechecks at most N verified bases, oldest first, and writes every sites row of that network", async () => {
  const s = web();
  const e = env();
  for (let i = 0; i < 8; i++) seedSite(e, { ws: "ws_" + i, base: `https://s${i}.example`, checkedAt: hoursAgo(30 + i) });
  seedSite(e, { ws: "ws_fresh", base: "https://fresh.example", checkedAt: hoursAgo(2) });
  seedSite(e, { ws: "ws_unverified", base: "https://nope.example", checkedAt: hoursAgo(99), verified: false });
  const other = seedSite(e, { ws: "ws_follow", base: "https://s7.example", checkedAt: null, filesCheck: null, verified: false });
  const r = await recheckVerifiedSites(e.DB, e, NOW, { limit: 3 });
  assert.equal(r.rechecked, 3);
  const checked = [...new Set(s.reads.filter((u) => u.endsWith("/agent-manifest.json")).map((u) => new URL(u).origin))];
  assert.deepEqual(checked, ["https://s7.example", "https://s6.example", "https://s5.example"]);
  const row = e.DB.raw.prepare("SELECT files_checked_at, files_hashes FROM sites WHERE id=?").get(other);
  assert.equal(row.files_checked_at, NOW, "a workspace that only follows s7 gets the fresh result too");
  assert.match(JSON.parse(row.files_hashes).manifestHash, /^[0-9a-f]{64}$/);
});

test("a transient failure stores nothing and the next pass retries it", async () => {
  const s = web({ down: ["https://slow.example"] });
  const e = env();
  const id = seedSite(e, { base: "https://slow.example", checkedAt: hoursAgo(30) });
  assert.equal((await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 })).rechecked, 0);
  assert.equal(e.DB.raw.prepare("SELECT files_checked_at FROM sites WHERE id=?").get(id).files_checked_at, hoursAgo(30));
  s.down = [];
  assert.equal((await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 })).rechecked, 1);
  assert.equal(events(e, "https://slow.example").length, 0);
});

test("a check that passed and now fails records one check_failing event per check per day", async () => {
  web({ noCors: ["https://a.example"] });
  const e = env();
  seedSite(e, { base: "https://a.example", checkedAt: hoursAgo(30) });
  await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 });
  assert.deepEqual(events(e, "https://a.example"), [{ kind: "check_failing", detail: { check: "manifest_cors" } }]);
  // Still failing an hour later and the next day: nothing new (it was failing before).
  e.DB.raw.prepare("UPDATE sites SET files_checked_at=?").run(hoursAgo(25));
  await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 });
  assert.equal(events(e, "https://a.example").length, 1);
});

test("changed file hashes record one files_changed event per new pair of hashes", async () => {
  const s = web();
  const e = env();
  seedSite(e, { base: "https://a.example", checkedAt: hoursAgo(30), hashes: JSON.stringify({ manifestHash: "1".repeat(64), networkHash: "2".repeat(64) }) });
  await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 });
  assert.deepEqual(events(e, "https://a.example").map((x) => x.kind), ["files_changed"]);
  e.DB.raw.prepare("UPDATE sites SET files_checked_at=?").run(hoursAgo(30));
  await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 });
  assert.equal(events(e, "https://a.example").length, 1, "the same new files aren't news twice");
  s.manifest = MANIFEST.replace("VoltParts", "VoltParts Pro");
  e.DB.raw.prepare("UPDATE sites SET files_checked_at=?").run(hoursAgo(30));
  await recheckVerifiedSites(e.DB, e, NOW, { limit: 6 });
  assert.equal(events(e, "https://a.example").length, 2);
  // A first check ever (no hashes stored) isn't a change.
  const e2 = env();
  seedSite(e2, { base: "https://b.example", checkedAt: hoursAgo(30) });
  await recheckVerifiedSites(e2.DB, e2, NOW, { limit: 6 });
  assert.equal(events(e2, "https://b.example").length, 0);
});

test("crossing 3, 10 and 25 records one milestone each; staying above records nothing", async () => {
  web();
  const e = env();
  const base = "https://a.example";
  seedSite(e, { base });
  const add = (k, from) => {
    for (let i = from; i < from + k; i++) seedWatch(e, { ws: "ws_w" + i, origin: base });
  };
  add(3, 0);
  await markDemand(e.DB, NOW);
  await markDemand(e.DB, NOW);
  add(8, 3);
  await markDemand(e.DB, NOW);
  add(15, 11);
  await markDemand(e.DB, NOW);
  const marks = events(e, base).filter((x) => x.kind === "waiting_milestone").map((x) => x.detail);
  assert.deepEqual(marks, [
    { item: "BAT-1", actionName: "get_part_availability", mark: 3, previous: 0 },
    { item: "BAT-1", actionName: "get_part_availability", mark: 10, previous: 3 },
    { item: "BAT-1", actionName: "get_part_availability", mark: 25, previous: 10 },
  ]);
});

test("items under 3 never make a milestone", async () => {
  web();
  const e = env();
  seedSite(e, { base: "https://a.example" });
  seedWatch(e, { ws: "ws_1", origin: "https://a.example" });
  seedWatch(e, { ws: "ws_2", origin: "https://a.example" });
  await markDemand(e.DB, NOW);
  assert.equal(events(e, "https://a.example").length, 0);
});

test("one push per workspace and site per day, bundling every new event", async () => {
  const s = web();
  const e = await pushOn();
  const site = seedSite(e, { ws: await subscribed(e, S1), base: "https://a.example" });
  const ins = (kind, detail, dedupe, at) => e.DB.raw.prepare("INSERT INTO site_events(id, base, kind, detail, dedupe, at) VALUES(?,?,?,?,?,?)").run("sev_" + dedupe, "https://a.example", kind, JSON.stringify(detail), dedupe, at);
  ins("waiting_milestone", { item: "BAT-1", actionName: "x", mark: 3, previous: 0 }, "m3", hoursAgo(5));
  ins("new_caller", { caller: "mendwell-agentic.vercel.app" }, "c1", hoursAgo(4));
  ins("check_failing", { check: "manifest_cors" }, "f1", hoursAgo(3));
  ins("files_changed", {}, "h1", hoursAgo(2));
  ins("new_caller", { caller: "old.example" }, "c0", "2026-11-29T00:00:00.000Z"); // before verification
  const r = await sendOwnerAlerts(e.DB, e, NOW, { limit: 3 });
  assert.equal(r.pushed, 1);
  assert.equal(s.pushes.length, 1);
  assert.equal(e.DB.raw.prepare("SELECT owner_pushed_at FROM sites WHERE id=?").get(site).owner_pushed_at, NOW);
  const body = ownerAlertBody("VoltParts", site, events(e, "https://a.example").slice(0, 4).map((x) => ({ ...x, at: NOW })));
  assert.deepEqual(body, {
    title: "VoltParts on W3GENT",
    body: "3 more people waiting on BAT-1 · a new site called you · the manifest CORS check started failing",
    url: `/app/s/${site}`,
    tag: `owner-${site}`,
  });
  // Later the same day: nothing new is sent even with a new event.
  ins("new_caller", { caller: "third.example" }, "c2", new Date(Date.parse(NOW) + 1800000).toISOString());
  assert.equal((await sendOwnerAlerts(e.DB, e, new Date(Date.parse(NOW) + 3600000).toISOString(), { limit: 3 })).pushed, 0);
  assert.equal((await sendOwnerAlerts(e.DB, e, new Date(Date.parse(NOW) + 25 * 3600000).toISOString(), { limit: 3 })).pushed, 1);
});

test("owner alerts off for one workspace still alert the other workspace that verified the same site", async () => {
  const s = web();
  const e = await pushOn();
  seedSite(e, { ws: await subscribed(e, S1), base: "https://a.example", alerts: 0 });
  seedSite(e, { ws: await subscribed(e, S2), base: "https://a.example" });
  e.DB.raw.prepare("INSERT INTO site_events(id, base, kind, detail, dedupe, at) VALUES(?,?,?,?,?,?)").run("sev_1", "https://a.example", "files_changed", "{}", "h1", hoursAgo(1));
  const r = await sendOwnerAlerts(e.DB, e, NOW, { limit: 3 });
  assert.equal(r.pushed, 1);
  assert.equal(s.pushes.length, 1);
});

test("an unverified workspace gets no owner push", async () => {
  const s = web();
  const e = await pushOn();
  seedSite(e, { ws: await subscribed(e, S3), base: "https://a.example", verified: false });
  e.DB.raw.prepare("INSERT INTO site_events(id, base, kind, detail, dedupe, at) VALUES(?,?,?,?,?,?)").run("sev_1", "https://a.example", "files_changed", "{}", "h1", hoursAgo(1));
  assert.equal((await sendOwnerAlerts(e.DB, e, NOW, { limit: 3 })).pushed, 0);
  assert.equal(s.pushes?.length ?? 0, 0);
});

test("call totals older than 90 days are deleted by the pass", async () => {
  web();
  const e = env();
  const ins = (day) => e.DB.raw.prepare("INSERT INTO call_totals(base, day, caller, action_name, channel, outcome, n) VALUES(?,?,?,?,?,?,1)").run("https://a.example", day, "w3gent.vercel.app", "x", "embed", "ok");
  ins("2026-08-01");
  ins("2026-11-30");
  const r = await runOwnerPass(e.DB, e, NOW);
  assert.ok(r);
  assert.deepEqual(e.DB.raw.prepare("SELECT day FROM call_totals").all().map((x) => x.day), ["2026-11-30"]);
  const state = JSON.parse(e.DB.raw.prepare("SELECT value FROM ops_state WHERE key='owner_pass'").get().value);
  assert.equal(state.at, NOW);
});

test("the scheduled handler runs the pass only at minute 47", async () => {
  web();
  const e = env();
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.parse("2026-12-02T05:46:00.000Z") }, e, ctx);
  await Promise.all(waits);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM ops_state WHERE key='owner_pass'").get().n, 0);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM ops_state WHERE key='watch_run'").get().n, 1);
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.parse("2026-12-02T05:47:00.000Z") }, e, ctx);
  await Promise.all(waits);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM ops_state WHERE key='owner_pass'").get().n, 1);
});

test("an ops-hidden listing is never re-listed by the daily recheck or by its owner", async () => {
  web();
  const e = env();
  e.DB.raw
    .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at, hidden_at, ops_hidden_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)")
    .run("lst_000000000001", "https://a.example", "parts_supply", "https://a.example/parts_supply", "https://a.example", "A", "", "ws_owner", "hidden", OLD, OLD, PASSING, OLD, OLD, OLD);
  await recheckListings(e.DB, e, NOW);
  assert.equal(e.DB.raw.prepare("SELECT status, checked_at FROM listings").get().status, "hidden");
  assert.equal(e.DB.raw.prepare("SELECT checked_at FROM listings").get().checked_at, OLD);
});

test("owner alerts can be turned off and on for a verified site only, and the site list says which", async () => {
  web();
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const wsId = e.DB.raw.prepare("SELECT id FROM workspaces").get().id;
  const id = seedSite(e, { ws: wsId, base: "https://a.example" });
  const follow = seedSite(e, { ws: wsId, base: "https://b.example", verified: false });
  assert.equal((await call(e, "GET", "/sites")).json.sites.find((x) => x.id === id).ownerAlerts, true);
  const off = await call(e, "PATCH", `/sites/${id}/owner-alerts`, { body: { on: false } });
  assert.equal(off.status, 200, off.text);
  assert.equal((await call(e, "GET", `/sites/${id}`)).json.site.ownerAlerts, false);
  assert.equal((await call(e, "PATCH", `/sites/${id}/owner-alerts`, { body: { on: "no" } })).status, 400);
  assert.equal((await call(e, "PATCH", `/sites/${follow}/owner-alerts`, { body: { on: true } })).json.reason, "not_verified");
  assert.ok(S2);
});

test("the owner can't list again a listing W3GENT's operator hid", async () => {
  const { serve, addSite, verify, BASE } = await import("./owner-helpers.mjs");
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  e.DB.raw
    .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at, hidden_at, ops_hidden_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)")
    .run("lst_000000000002", BASE, "parts_supply", BASE + "/parts_supply", BASE, "V", "", "ws_x", "hidden", OLD, OLD, PASSING, OLD, OLD, OLD);
  const r = await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal(r.status, 403);
  assert.equal(r.json.reason, "hidden_by_operator");
});
