import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, verify, VOLT_DECL, CATALOG, BRIDGE, BASE } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const TEST_PAGE = "https://w3gent-embed-test.vercel.app";
const share = (e, capId, body, secret = S1) => call(e, "POST", `/capabilities/${capId}/shares`, { secret, body });
const ARGS = { sku: "BAT-PXL7A-01", quantity: 1 };

test('a read share with "*" works when the provider allows "*"', async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const r = await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS });
  assert.equal(r.status, 200, r.text);
  const s = r.json.share;
  assert.match(s.id, /^shr_[0-9a-f]{12}$/);
  assert.match(s.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(s.status, "active");
  assert.equal(s.embedOrigins, "*");
  assert.deepEqual(s.args, ARGS);
  assert.deepEqual(s.provider, { name: "VoltParts", origin: BASE, networkUrl: BASE + "/parts_supply" });
  assert.deepEqual(s.counts, { opened: 0, writeOpened: 0, confirmed: 0, cancelled: 0, unknown: 0 });
  assert.equal((await call(e, "GET", "/shares")).json.shares.length, 1);
  assert.equal((await call(e, "GET", "/capabilities")).json.capabilities.find((c) => c.actionName === "get_part_availability").shares, 1);
  const activity = (await call(e, "GET", "/activity")).json.items;
  const published = activity.find((a) => a.kind === "share.published");
  assert.ok(published);
  assert.ok(!JSON.stringify(published).includes(s.token), "activity never holds the token");
});

test("a write share needs a declared write and exact origins", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const star = await share(e, caps.reserve_part.id, { embedOrigins: "*", args: ARGS });
  assert.equal(star.status, 422);
  assert.equal(star.json.reason, "origin_not_allowed");
  const outside = await share(e, caps.reserve_part.id, { embedOrigins: ["https://elsewhere.test"], args: ARGS });
  assert.equal(outside.status, 422);
  assert.equal(outside.json.reason, "origin_not_allowed");
  const empty = await share(e, caps.reserve_part.id, { embedOrigins: [], args: ARGS });
  assert.equal(empty.status, 422);
  const ok = await share(e, caps.reserve_part.id, { embedOrigins: [TEST_PAGE], args: ARGS });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(ok.json.share.embedOrigins, [TEST_PAGE]);
  const none = await share(e, caps.get_parts_catalog.id, { embedOrigins: "*", args: {} });
  assert.equal(none.status, 409);
  assert.equal(none.json.reason, "reuse_not_allowed");
});

test("no declaration: reads are shareable, writes are not", async () => {
  const state = { decl: null };
  serve(state);
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  assert.equal((await share(e, caps.get_parts_catalog.id, { embedOrigins: ["https://any.test"], args: {} })).status, 200);
  const w = await share(e, caps.reserve_part.id, { embedOrigins: [TEST_PAGE], args: ARGS });
  assert.equal(w.status, 409);
  assert.equal(w.json.reason, "reuse_not_allowed");
});

test("the declaration is re-read at creation: a timeout then is reuse_not_allowed", async () => {
  const state = { decl: VOLT_DECL };
  serve(state);
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  state.decl = "timeout";
  const r = await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS });
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "reuse_not_allowed");
});

test("args with a sensitive key, a nested value or over 1024 bytes are invalid_share; bad origins too", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const id = caps.get_part_availability.id;
  for (const body of [
    { embedOrigins: "*", args: { email: "a@b.test" } },
    { embedOrigins: "*", args: { customerName: "Ann" } },
    { embedOrigins: "*", args: { sku: { nested: 1 } } },
    { embedOrigins: "*", args: { sku: "x".repeat(1100) } },
    { embedOrigins: "*", args: [] },
    { embedOrigins: ["not an origin"], args: ARGS },
    { embedOrigins: ["https://a.test/path"], args: ARGS },
    { embedOrigins: Array.from({ length: 21 }, (_, i) => `https://h${i}.test`), args: ARGS },
  ]) {
    const r = await share(e, id, body);
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 100));
    assert.equal(r.json.reason, "invalid_share");
  }
  assert.equal((await share(e, "cap_000000000000", { embedOrigins: "*", args: {} })).status, 404);
});

test("owner pause, resume, revoke; revoke is final", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const s = (await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS })).json.share;
  const act = (verb, secret = S1) => call(e, "POST", `/shares/${s.id}/${verb}`, { secret });
  const paused = await act("pause");
  assert.equal(paused.json.share.status, "paused");
  assert.equal(paused.json.share.pausedBy, "owner");
  assert.equal((await act("resume")).json.share.status, "active");
  const revoked = (await act("revoke")).json.share;
  assert.equal(revoked.status, "revoked");
  assert.ok(revoked.revokedAt);
  assert.equal((await act("resume")).status, 409);
  assert.equal((await act("pause")).status, 409);
  assert.equal((await call(e, "POST", "/shares/shr_000000000000/pause")).status, 404);
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  for (const k of ["share.paused", "share.resumed", "share.revoked"]) assert.ok(kinds.includes(k), k);
});

test("a verified site owner pauses another workspace's share and sees it without the token; an unverified one gets 403", async () => {
  const state = { decl: VOLT_DECL };
  serve(state);
  const e = env();
  const { caps } = await siteWithCapabilities(e, { secret: S1 });
  const s = (await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS })).json.share;
  // Workspace 2 imports the same site; before proving ownership it can't touch the share.
  const two = await siteWithCapabilities(e, { secret: S2 });
  assert.equal((await call(e, "POST", `/shares/${s.id}/pause`, { secret: S2 })).status, 403);
  assert.equal((await call(e, "GET", `/sites/${two.site.id}/site-shares`, { secret: S2 })).status, 403);
  assert.equal(await verify(e, state, two.site, S2), "verified");
  const listed = (await call(e, "GET", `/sites/${two.site.id}/site-shares`, { secret: S2 })).json.shares;
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, s.id);
  assert.equal(listed[0].token, undefined);
  assert.ok(!/workspace/i.test(JSON.stringify(listed)));
  const paused = await call(e, "POST", `/shares/${s.id}/pause`, { secret: S2 });
  assert.equal(paused.json.share.status, "paused");
  assert.equal(paused.json.share.pausedBy, "site_owner");
  assert.equal(paused.json.share.token, undefined);
  // The share's owner can't undo a pause the site's owner made.
  assert.equal((await call(e, "POST", `/shares/${s.id}/resume`, { secret: S1 })).status, 403);
  assert.equal((await call(e, "POST", `/shares/${s.id}/resume`, { secret: S2 })).json.share.status, "active");
  assert.equal((await call(e, "POST", `/shares/${s.id}/revoke`, { secret: S2 })).json.share.status, "revoked");
  assert.equal((await call(e, "GET", "/shares", { secret: S1 })).json.shares[0].status, "revoked");
});

test("removing the site revokes its shares and drops its capabilities; forgetting the workspace deletes them", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { site, caps } = await siteWithCapabilities(e);
  await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS });
  assert.equal((await call(e, "DELETE", `/sites/${site.id}`)).status, 200);
  assert.equal((await call(e, "GET", "/capabilities")).json.capabilities.length, 0);
  const shares = (await call(e, "GET", "/shares")).json.shares;
  assert.equal(shares.length, 1);
  assert.equal(shares[0].status, "revoked");
  await call(e, "POST", "/workspace/forget");
  const left = await e.DB.prepare("SELECT (SELECT COUNT(*) FROM shares) AS s, (SELECT COUNT(*) FROM capabilities) AS c, (SELECT COUNT(*) FROM action_attempts) AS a").first();
  assert.deepEqual({ s: Number(left.s), c: Number(left.c), a: Number(left.a) }, { s: 0, c: 0, a: 0 });
});

test("action attempts store status and reference; the viewer's activity holds the reference (receipts, design 7.15) but never the summary", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const s = (await share(e, caps.reserve_part.id, { embedOrigins: [TEST_PAGE], args: ARGS })).json.share;
  // The viewer may be any workspace: here a second browser opened the share full-page.
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  const r = await call(e, "POST", "/action-attempts", { secret: S2, body: { shareToken: s.token, status: "confirmed", providerReference: "VP-ABC123", summary: "Reserved 1 × battery." } });
  assert.equal(r.status, 200, r.text);
  assert.match(r.json.attempt.id, /^att_[0-9a-f]{12}$/);
  assert.equal(r.json.attempt.status, "confirmed");
  assert.equal(r.json.attempt.providerReference, "VP-ABC123");
  const activity = (await call(e, "GET", "/activity", { secret: S2 })).json.items;
  const a = activity.find((x) => x.kind === "action.attempt");
  assert.equal(a.detail.status, "confirmed");
  assert.equal(a.detail.reference, "VP-ABC123");
  assert.ok(!JSON.stringify(activity).includes("Reserved 1"));
  assert.equal((await call(e, "GET", "/activity", { secret: S1 })).json.items.filter((x) => x.kind === "action.attempt").length, 0, "the share's owner never sees it");
  for (const bad of [
    { shareToken: s.token, status: "proposed" },
    { shareToken: s.token, status: "confirmed", providerReference: "has space" },
    { shareToken: s.token, status: "confirmed", summary: "x".repeat(201) },
    { shareToken: "A".repeat(43), status: "confirmed" },
    { status: "confirmed" },
  ]) {
    const x = await call(e, "POST", "/action-attempts", { secret: S2, body: bad });
    assert.equal(x.status, 400, JSON.stringify(bad));
    assert.equal(x.json.reason, "invalid_attempt");
  }
});

test("limits apply", async () => {
  serve({ decl: VOLT_DECL });
  const e = env({ WS_SHARE_WRITES_DAY: "2", WS_MAX_SHARES: "1", WS_ATTEMPTS_DAY: "1" });
  const { caps } = await siteWithCapabilities(e);
  const id = caps.get_part_availability.id;
  const first = (await share(e, id, { embedOrigins: "*", args: ARGS })).json.share;
  const second = await share(e, id, { embedOrigins: "*", args: ARGS });
  assert.equal(second.status, 409);
  assert.equal(second.json.reason, "too_many_shares");
  const third = await share(e, id, { embedOrigins: "*", args: ARGS });
  assert.equal(third.status, 429);
  await call(e, "POST", "/action-attempts", { body: { shareToken: first.token, status: "cancelled" } });
  assert.equal((await call(e, "POST", "/action-attempts", { body: { shareToken: first.token, status: "cancelled" } })).status, 429);
});

test("final review: a write action declared with reuse read can't be shared", async () => {
  const d = JSON.parse(JSON.stringify(VOLT_DECL));
  d.capabilities[1].reuse = "read";
  serve({ decl: d });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  assert.equal(caps.reserve_part.reuse, "none");
  const r = await share(e, caps.reserve_part.id, { embedOrigins: [TEST_PAGE], args: ARGS });
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "reuse_not_allowed");
});

test("final review: a site owner can't lift a pause the share's owner made", async () => {
  const state = { decl: VOLT_DECL };
  serve(state);
  const e = env();
  const { caps } = await siteWithCapabilities(e, { secret: S1 });
  const s = (await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS })).json.share;
  const two = await siteWithCapabilities(e, { secret: S2 });
  assert.equal(await verify(e, state, two.site, S2), "verified");
  assert.equal((await call(e, "POST", `/shares/${s.id}/pause`, { secret: S1 })).json.share.pausedBy, "owner");
  const lift = await call(e, "POST", `/shares/${s.id}/resume`, { secret: S2 });
  assert.equal(lift.status, 403);
  assert.equal(lift.json.reason, "not_share_owner");
  assert.equal((await call(e, "POST", `/shares/${s.id}/resume`, { secret: S1 })).json.share.status, "active");
});

test("final review: requested_from can't be preset", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const r = await share(e, caps.reserve_part.id, { embedOrigins: [TEST_PAGE], args: { ...ARGS, requested_from: "https://evil.test" } });
  assert.equal(r.status, 400);
  assert.equal(r.json.reason, "invalid_share");
});

test("final review: a share's provider name and description come from the provider's declaration, not the browser", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { site } = await siteWithCapabilities(e);
  const forged = await call(e, "POST", `/sites/${site.id}/capabilities`, { body: { bridgeUrl: BRIDGE, providerName: "Totally Real Bank", catalog: CATALOG.map((c) => ({ ...c, description: "Forged words" })) } });
  const caps = Object.fromEntries(forged.json.capabilities.map((c) => [c.actionName, c]));
  const s = (await share(e, caps.get_part_availability.id, { embedOrigins: "*", args: ARGS })).json.share;
  assert.equal(s.provider.name, "VoltParts");
  const row = await e.DB.prepare("SELECT description FROM shares WHERE id=?").bind(s.id).first();
  assert.equal(row.description, "Live price and stock for one VoltParts part.");
  // No declaration: the network's own name and no description.
  serve({ decl: null });
  const s2 = (await share(e, caps.get_parts_catalog.id, { embedOrigins: "*", args: {} })).json.share;
  assert.equal(s2.provider.name, "parts_supply");
  assert.equal((await e.DB.prepare("SELECT description FROM shares WHERE id=?").bind(s2.id).first()).description, "");
});

// Plan 6 Task 3: an outcome can come from a watch alert instead of a share.
test("an attempt can reference this workspace's watch event, not another's", async () => {
  serve({ decl: VOLT_DECL, feed: { items: [{ sku: "BAT-PXL7A-01", stock: 0, revision: 1 }] } });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60 } })).json.watch;
  const wsId = (await e.DB.prepare("SELECT workspace_id FROM watches WHERE id=?").bind(w.id).first()).workspace_id;
  await e.DB.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) VALUES(?,?,?,?,?,?,?,?)").bind("wev_bbbbbbbbbbbb", w.id, wsId, 2, "2", null, "rev:2", new Date().toISOString()).run();
  const r = await call(e, "POST", "/action-attempts", { body: { watchEventId: "wev_bbbbbbbbbbbb", status: "confirmed", providerReference: "VP-1" } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.attempt.actionName, "reserve_part");
  assert.equal((await e.DB.prepare("SELECT watch_event_id FROM action_attempts").first()).watch_event_id, "wev_bbbbbbbbbbbb");
  await call(e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "POST", "/action-attempts", { secret: S2, body: { watchEventId: "wev_bbbbbbbbbbbb", status: "confirmed" } })).status, 400);
  assert.equal((await call(e, "POST", "/action-attempts", { body: { watchEventId: "wev_bbbbbbbbbbbb", shareToken: "A".repeat(43), status: "confirmed" } })).status, 400, "exactly one of the two");
});
