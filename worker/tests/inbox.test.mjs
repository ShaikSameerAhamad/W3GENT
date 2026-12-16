// O2 Task 4: one inbox (D1 Task 7), Drift Guard's fingerprints when a watch starts, and measurement.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { checkSiteFiles } from "../src/site-check.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, verify, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";
import { MANIFEST, NETWORK } from "./owner-helpers.mjs";

afterEach(restoreFetch);
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const CORS = { "access-control-allow-origin": "*" };
// reuse-helpers' web plus VoltParts' manifest and network file (state.files false: they 404).
function serveAll(s) {
  serve(s);
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (s.files !== false && u === BASE + "/agent-manifest.json") return new Response(MANIFEST, { status: 200, headers: CORS });
    if (s.files !== false && u === BASE + "/parts_supply.network.json") return new Response(NETWORK, { status: 200, headers: CORS });
    return inner(url, init);
  };
}
async function setup(state = {}, envOver = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0), ...state };
  serveAll(s);
  const e = env(envOver);
  const { site, caps } = await siteWithCapabilities(e);
  return { e, s, site, caps };
}
const watchBody = (caps, item = "BAT-PXL7A-01") => ({ capabilityId: caps.get_part_availability.id, itemValue: item, field: "stock", op: "gt", value: 0, cadence: 60 });
let k = 0;
async function alert(e, watchId, { ageDays = 0 } = {}) {
  const ws = (await e.DB.prepare("SELECT workspace_id FROM watches WHERE id=?").bind(watchId).first()).workspace_id;
  const id = "wev_" + String(++k).padStart(12, "0");
  await e.DB.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, dedupe_key, created_at) VALUES(?,?,?,?,?,?)").bind(id, watchId, ws, 3, id, new Date(Date.now() - ageDays * 86400000 - k * 1000).toISOString()).run();
  return id;
}
const inbox = async (e, secret = S1) => (await call(e, "GET", "/inbox", { secret })).json;
const stat = (e, metric) => Number(e.DB.raw.prepare("SELECT COALESCE(SUM(value),0) AS v FROM product_stats WHERE metric=?").get(metric).v);

test("an alert with a follow-up and no confirmed or unknown attempt waits for 7 days", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const fresh = await alert(e, w.id);
  const old = await alert(e, w.id, { ageDays: 8 });
  const i = await inbox(e);
  assert.equal(i.ok, true);
  assert.deepEqual(i.waiting.map((a) => a.id), [fresh]);
  const a = i.waiting[0];
  assert.deepEqual(Object.keys(a).sort(), ["createdAt", "field", "id", "kind", "observed", "provider", "seen", "startedFrom", "title", "url", "waiting", "watchId"]);
  assert.equal(a.kind, "alert");
  assert.equal(a.url, `/app/waits/${w.id}/alert/${fresh}`);
  assert.equal(a.title, "VoltParts: BAT-PXL7A-01 stock > 0");
  assert.equal(a.waiting, true);
  assert.equal(i.latest.find((x) => x.id === old).waiting, false);
  // No follow-up action: never waiting.
  await e.DB.prepare("UPDATE watches SET followup_action=NULL").run();
  assert.equal((await inbox(e)).waiting.length, 0);
});

test("a cancelled attempt still waits; a confirmed one doesn't", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const id = await alert(e, w.id);
  await call(e, "POST", "/action-attempts", { body: { watchEventId: id, status: "cancelled" } });
  assert.equal((await inbox(e)).waiting.length, 1);
  await call(e, "POST", "/action-attempts", { body: { watchEventId: id, status: "confirmed", providerReference: "VP-9" } });
  assert.equal((await inbox(e)).waiting.length, 0);
});

test("dismiss removes it from waiting but not from latest", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const id = await alert(e, w.id);
  for (let n = 0; n < 2; n++) assert.equal((await call(e, "POST", "/inbox/dismiss", { body: { eventId: id } })).status, 200);
  const i = await inbox(e);
  assert.equal(i.waiting.length, 0);
  assert.equal(i.latest[0].id, id);
  assert.equal(i.latest[0].seen, false, "dismissing never marks it seen");
  assert.equal((await call(e, "POST", "/inbox/dismiss", { body: { eventId: "nope" } })).status, 400);
});

// SaaS refine Task 11: "Mark all as seen" clears the bell for this workspace only, and never dismisses.
test("mark all as seen clears unread for this workspace only", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  await alert(e, w.id);
  await alert(e, w.id);
  assert.equal((await inbox(e)).unread, 2);
  const r = await call(e, "POST", "/inbox/seen", { body: {} });
  assert.equal(r.status, 200);
  assert.equal(r.json.marked, 2);
  const i = await inbox(e);
  assert.equal(i.unread, 0);
  assert.equal(i.waiting.length, 2, "seen alerts still wait for a decision");
  assert.ok(i.latest.every((x) => x.kind !== "alert" || x.seen));
  assert.equal((await call(e, "POST", "/inbox/seen", { body: {} })).json.marked, 0);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "POST", "/inbox/seen", { secret: S2, body: {} })).json.marked, 0);
});

test("latest merges alerts and receipts newest first, at most 30", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const ids = [];
  for (let n = 0; n < 32; n++) ids.push(await alert(e, w.id, { ageDays: 0 }));
  await call(e, "POST", "/action-attempts", { body: { watchEventId: ids[0], status: "confirmed", providerReference: "VP-RECEIPT", summary: "Reserved." } });
  const i = await inbox(e);
  assert.equal(i.latest.length, 30);
  assert.equal(i.latest[0].kind, "receipt");
  assert.deepEqual(Object.keys(i.latest[0]).sort(), ["createdAt", "id", "kind", "provider", "reference", "status", "summary", "url"]);
  assert.equal(i.latest[0].url, "/app/receipts#" + i.latest[0].id);
  const times = i.latest.map((x) => x.createdAt);
  assert.deepEqual([...times].sort().reverse(), times);
  assert.ok(i.waiting.length <= 20);
});

test("unread matches the watches route", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const a = await alert(e, w.id);
  await alert(e, w.id);
  await call(e, "POST", `/watches/${w.id}/events/${a}/seen`);
  assert.equal((await inbox(e)).unread, 1);
  assert.equal((await call(e, "GET", "/watches")).json.unread, 1);
  assert.equal((await inbox(e)).latest.find((x) => x.id === a).seen, true);
});

test("another workspace's alerts and receipts never appear", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const id = await alert(e, w.id);
  await call(e, "POST", "/action-attempts", { body: { watchEventId: id, status: "confirmed", providerReference: "VP-1" } });
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  const other = await inbox(e, S2);
  assert.deepEqual([other.waiting.length, other.latest.length, other.unread], [0, 0, 0]);
  assert.equal((await call(e, "POST", "/inbox/dismiss", { secret: S2, body: { eventId: id } })).status, 404);
});

test("a watch stores the provider's file and declaration hashes at activation, and the linked site's snapshot when the hashes match", async () => {
  const { e, caps, site } = await setup();
  await e.DB.prepare("UPDATE sites SET manifest_hash=?, network_hash=? WHERE id=?").bind(await sha(MANIFEST), await sha(NETWORK), site.id).run();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const d = (await call(e, "GET", `/watches/${w.id}`)).json.watch.drift;
  assert.equal(d.networkUrl, BASE + "/parts_supply");
  assert.equal(d.manifestHash, await sha(MANIFEST));
  assert.equal(d.networkHash, await sha(NETWORK));
  assert.equal(d.declarationHash, await sha(JSON.stringify(VOLT_DECL)));
  assert.equal(d.snapshot.name, "parts_supply");
  assert.match(d.savedAt, /^\d{4}-/);
  // The site's stored hashes differ from what the server read: no snapshot to diff against.
  const second = (await call(e, "POST", "/watches", { body: watchBody(caps, "BAT-OP11-01") })).json.watch;
  await e.DB.prepare("UPDATE sites SET manifest_hash=? WHERE id=?").bind("c".repeat(64), site.id).run();
  const third = (await call(e, "POST", "/watches", { body: { ...watchBody(caps, "BAT-OP11-01"), op: "gte", value: 2 } })).json.watch;
  assert.ok((await call(e, "GET", `/watches/${second.id}`)).json.watch.drift.snapshot);
  assert.equal((await call(e, "GET", `/watches/${third.id}`)).json.watch.drift.snapshot, null);
});

test("a watch whose provider's files can't be read starts with drift null", async () => {
  const { e, caps } = await setup({ files: false });
  const r = await call(e, "POST", "/watches", { body: watchBody(caps) });
  assert.equal(r.status, 200, r.text);
  assert.equal((await call(e, "GET", `/watches/${r.json.watch.id}`)).json.watch.drift, null);
});

test("drift is on the single watch and the alert, not in the list", async () => {
  const { e, caps } = await setup();
  const w = (await call(e, "POST", "/watches", { body: watchBody(caps) })).json.watch;
  const id = await alert(e, w.id);
  assert.equal((await call(e, "GET", "/watches")).json.watches[0].drift, undefined);
  assert.ok((await call(e, "GET", `/watches/${w.id}/events/${id}`)).json.watch.drift);
  assert.equal(w.drift, undefined, "the activation answer stays as it was");
});

test("checkSiteFiles returns sha256 hashes of the manifest and network text", async () => {
  serveAll({ decl: VOLT_DECL });
  const r = await checkSiteFiles(BASE, "parts_supply");
  assert.equal(r.ok, true);
  assert.equal(r.manifestHash, await sha(MANIFEST));
  assert.equal(r.networkHash, await sha(NETWORK));
});

test("product_stats counts new workspaces, added and verified sites, dashboards on, and inbox opens", async () => {
  const { e, s, site } = await setup();
  assert.equal(stat(e, "workspaces_new"), 1);
  assert.equal(stat(e, "sites_added"), 1);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  assert.equal(stat(e, "workspaces_new"), 1);
  assert.equal(await verify(e, s, site), "verified");
  await call(e, "POST", `/sites/${site.id}/verify/check`);
  assert.equal(stat(e, "sites_verified"), 1);
  await call(e, "POST", `/sites/${site.id}/dashboard`);
  assert.equal(stat(e, "public_dashboards_on"), 1);
  await inbox(e);
  await inbox(e);
  assert.equal(stat(e, "inbox_opened"), 2);
  const today = new Date().toISOString().slice(0, 10);
  assert.deepEqual(e.DB.raw.prepare("SELECT DISTINCT day FROM product_stats").all().map((r) => r.day), [today]);
});

test("first_number_ms samples the time from a new site to its first stored file check, once", async () => {
  const { e, site } = await setup();
  await e.DB.prepare("UPDATE sites SET added_at=? WHERE id=?").bind(new Date(Date.now() - 4000).toISOString(), site.id).run();
  assert.equal((await call(e, "POST", `/sites/${site.id}/file-check`)).status, 200);
  await call(e, "POST", `/sites/${site.id}/file-check`);
  const rows = e.DB.raw.prepare("SELECT value FROM product_samples WHERE metric='first_number_ms'").all();
  assert.equal(rows.length, 1);
  assert.ok(rows[0].value >= 4000 && rows[0].value < 60000, String(rows[0].value));
});

test("last_seen is written only when its day changes or it is over an hour old", async () => {
  const { e } = await setup();
  const ws = () => e.DB.raw.prepare("SELECT last_seen FROM workspaces").get().last_seen;
  const recent = new Date(Date.now() - 10 * 60000).toISOString();
  e.DB.raw.prepare("UPDATE workspaces SET last_seen=?").run(recent);
  await call(e, "GET", "/sites");
  if (recent.slice(0, 10) === new Date().toISOString().slice(0, 10)) assert.equal(ws(), recent);
  const old = new Date(Date.now() - 2 * 3600000).toISOString();
  e.DB.raw.prepare("UPDATE workspaces SET last_seen=?").run(old);
  await call(e, "GET", "/sites");
  assert.notEqual(ws(), old);
});

test("owner_return_7d counts a verified owner seen again within 7 days, once a day", async () => {
  const { e, s, site } = await setup();
  e.DB.raw.prepare("UPDATE workspaces SET last_seen=?").run(new Date(Date.now() - 3 * 86400000).toISOString());
  await call(e, "GET", "/sites");
  assert.equal(stat(e, "owner_return_7d"), 0, "not a verified owner yet");
  assert.equal(await verify(e, s, site), "verified");
  e.DB.raw.prepare("UPDATE workspaces SET last_seen=?").run(new Date(Date.now() - 3 * 86400000).toISOString());
  await call(e, "GET", "/sites");
  await call(e, "GET", "/sites");
  assert.equal(stat(e, "owner_return_7d"), 1);
  e.DB.raw.prepare("UPDATE workspaces SET last_seen=?").run(new Date(Date.now() - 9 * 86400000).toISOString());
  await call(e, "GET", "/sites");
  assert.equal(stat(e, "owner_return_7d"), 1, "a return after 9 days isn't within 7");
});
