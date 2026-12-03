// O2 final review fixes (Worker), each written to fail first.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { recheckVerifiedSites, runOwnerPass, ownerAlertBody } from "../src/owner-pass.js";
import { env, callWorker, S1 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, verify, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";
import { MANIFEST, NETWORK, seedWatch } from "./owner-helpers.mjs";

afterEach(restoreFetch);
const ARGS = { sku: "BAT-PXL7A-01", quantity: 1 };
const CORS = { "access-control-allow-origin": "*" };

async function owner(envOver = {}, state = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0), ...state };
  serve(s);
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (s.siteDown && (u.endsWith("/agent-manifest.json") || u.endsWith(".network.json"))) throw new TypeError("down");
    if (u === BASE + "/agent-manifest.json") return new Response(MANIFEST, { status: 200, headers: CORS });
    if (u === BASE + "/parts_supply.network.json") return new Response(NETWORK, { status: 200, headers: CORS });
    return inner(url, init);
  };
  const e = env(envOver);
  const { site, caps } = await siteWithCapabilities(e);
  assert.equal(await verify(e, s, site), "verified");
  return { e, s, site, caps };
}
const ev = (e, token, kind) => callWorker(worker, e, "POST", `/embeds/${token}/events`, { body: { kind }, headers: { "x-client-ip": String(Math.random()) } });
const total = (e) => Number(e.DB.raw.prepare("SELECT COALESCE(SUM(n),0) AS n FROM call_totals").get().n);

// Important 1: an anonymous embed event can't inflate a site's call counts without bound.
test("embed events past the per-share daily cap are accepted but not counted", async () => {
  const { e, caps } = await owner({ EMBED_CALLS_SHARE_DAY: "3", CALLS_BASE_DAY: "1000" });
  const share = (await call(e, "POST", `/capabilities/${caps.get_part_availability.id}/shares`, { body: { embedOrigins: "*", args: ARGS } })).json.share;
  for (let i = 0; i < 5; i++) assert.equal((await ev(e, share.token, "read_ran")).status, 200);
  assert.equal(total(e), 3);
});

test("calls past the per-site daily cap are not counted, whatever share they come from", async () => {
  const { e, caps } = await owner({ EMBED_CALLS_SHARE_DAY: "100", CALLS_BASE_DAY: "4" });
  for (let k = 0; k < 3; k++) {
    const share = (await call(e, "POST", `/capabilities/${caps.get_part_availability.id}/shares`, { body: { embedOrigins: "*", args: ARGS } })).json.share;
    for (let i = 0; i < 2; i++) await ev(e, share.token, "read_ran");
  }
  assert.equal(total(e), 4);
});

// Important 2: the hourly pass re-reads the ownership proof, so a removed code ends the owner's powers.
test("a proof removed without a manual check stops the demand key and the analytics within a pass", async () => {
  const { e, s, site } = await owner();
  const { key } = (await call(e, "POST", `/sites/${site.id}/demand-key`)).json;
  e.DB.raw.prepare("UPDATE sites SET files_checked_at=?").run("2026-11-01T00:00:00.000Z");
  s.code = ""; // the owner's code is gone from the site
  await recheckVerifiedSites(e.DB, e, new Date().toISOString(), { limit: 6 });
  const pub = await callWorker(worker, e, "GET", "/public/demand?origin=" + encodeURIComponent(BASE), { headers: { authorization: "Bearer " + key } });
  assert.equal(pub.json.reason, "invalid_key");
  assert.equal((await call(e, "GET", `/sites/${site.id}/analytics`)).json.reason, "not_verified");
});

// Important 4: a site that never answers neither starves the rotation nor stays silent.
test("an unreachable site moves to the back of the rotation and reports failing after three tries", async () => {
  const { e, s, site } = await owner({}, { siteDown: true });
  e.DB.raw.prepare("UPDATE sites SET files_check=?, files_checked_at=?").run(JSON.stringify([{ id: "https", status: "passed", detail: "ok" }, { id: "manifest_found", status: "passed", detail: "ok" }]), "2026-11-01T00:00:00.000Z");
  const at = (h) => new Date(Date.parse("2026-12-02T00:00:00.000Z") + h * 3600000).toISOString();
  await recheckVerifiedSites(e.DB, e, at(0), { limit: 6 });
  assert.equal(e.DB.raw.prepare("SELECT files_tries FROM sites WHERE id=?").get(site.id).files_tries, 1);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM site_events").get().n, 0);
  // Tried an hour ago: not due again until its turn (20 h after the try).
  assert.equal((await recheckVerifiedSites(e.DB, e, at(1), { limit: 6 })).rechecked, 0);
  await recheckVerifiedSites(e.DB, e, at(21), { limit: 6 });
  await recheckVerifiedSites(e.DB, e, at(42), { limit: 6 });
  const events = e.DB.raw.prepare("SELECT kind, detail FROM site_events").all();
  assert.deepEqual(events.map((x) => [x.kind, JSON.parse(x.detail).check]), [["check_failing", "manifest_found"]]);
  assert.match(e.DB.raw.prepare("SELECT files_check FROM sites WHERE id=?").get(site.id).files_check, /couldn't be reached/);
  assert.ok(s);
});

// Important 5: the owner pass has its own hourly trigger (15 min wall time), not the every-minute one.
test("the owner pass runs on its own hourly cron, never inside the every-minute run", async () => {
  await owner();
  const e = env();
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  await worker.scheduled({ cron: "* * * * *", scheduledTime: Date.parse("2026-12-02T05:47:00.000Z") }, e, ctx);
  await Promise.all(waits);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM ops_state WHERE key='owner_pass'").get().n, 0);
  await worker.scheduled({ cron: "47 * * * *", scheduledTime: Date.parse("2026-12-02T05:47:00.000Z") }, e, ctx);
  await Promise.all(waits);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM ops_state WHERE key='owner_pass'").get().n, 1);
});

test("owner alerts wait when the recheck ran out of subrequests", async () => {
  const { e } = await owner();
  const sent = [];
  e.DB.raw.prepare("INSERT INTO site_events(id, base, kind, detail, dedupe, at) VALUES(?,?,?,?,?,?)").run("sev_1", BASE, "files_changed", "{}", "x", new Date().toISOString());
  const r = await runOwnerPass(e.DB, e, new Date().toISOString(), { fetchImpl: async (u) => (sent.push(String(u)), Promise.reject(Object.assign(new Error("Too many subrequests."), { name: "Error" }))) });
  assert.ok(r);
  assert.equal(r.stoppedAt, "subrequest_limit");
  assert.equal(e.DB.raw.prepare("SELECT owner_pushed_at FROM sites").get().owner_pushed_at, null);
});

// Re-graded minors.
test("a push bundling marks 3 and 10 says 10 more people waiting", () => {
  const events = [
    { kind: "waiting_milestone", detail: { item: "BAT-1", mark: 3, previous: 0 }, at: "2026-12-02T01:00:00.000Z" },
    { kind: "waiting_milestone", detail: { item: "BAT-1", mark: 10, previous: 3 }, at: "2026-12-02T02:00:00.000Z" },
  ];
  assert.equal(ownerAlertBody("VoltParts", "site_x", events).body, "10 more people waiting on BAT-1");
});

test("the Waiting tile counts only people waiting on items that are shown", async () => {
  const { e, site } = await owner();
  for (let i = 0; i < 2; i++) seedWatch(e, { ws: "ws_a" + i, item: "BAT-1" });
  for (let i = 0; i < 2; i++) seedWatch(e, { ws: "ws_b" + i, item: "CHR-2" });
  const a = (await call(e, "GET", `/sites/${site.id}/analytics`)).json;
  assert.equal(a.waiting.watching, null, "four people, but no item has 3");
  for (let i = 0; i < 3; i++) seedWatch(e, { ws: "ws_c" + i, item: "SCR-3" });
  assert.equal((await call(e, "GET", `/sites/${site.id}/analytics`)).json.waiting.watching, 3);
});

test("a receipt check counts receipts_checked", async () => {
  const { e, caps, s } = await owner();
  const share = (await call(e, "POST", `/capabilities/${caps.reserve_part.id}/shares`, { body: { embedOrigins: ["https://w3gent-embed-test.vercel.app"], args: ARGS } })).json.share;
  await call(e, "POST", "/action-attempts", { body: { shareToken: share.token, status: "confirmed", providerReference: "VP-1", verifyUrl: BASE + "/api/receipts/check?reference=VP-1&check=x" } });
  const id = (await call(e, "GET", "/receipts")).json.receipts[0].id;
  await call(e, "POST", `/receipts/${id}/check`);
  assert.equal(Number(e.DB.raw.prepare("SELECT COALESCE(SUM(value),0) AS v FROM product_stats WHERE metric='receipts_checked'").get().v), 1);
  assert.ok(s && S1);
});
