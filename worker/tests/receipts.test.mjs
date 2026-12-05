// O2 Task 2 (D1 Task 5): the receipts wallet — provider check links, checks, evidence and the export,
// all in the hash-linked activity; plus the Plan 5 share minors folded in.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const TEST_PAGE = "https://w3gent-embed-test.vercel.app";
const ARGS = { sku: "BAT-PXL7A-01", quantity: 1 };
const CHECK = BASE + "/api/receipts/check?reference=VP-ABC123&check=0123456789abcdef0123456789abcdef";

// A write share by S1, opened full-page by S2 (the viewer, whose receipt it is).
async function writeShare(state = {}, envOver = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0), ...state };
  serve(s);
  const e = env(envOver);
  const { caps } = await siteWithCapabilities(e);
  const share = (await call(e, "POST", `/capabilities/${caps.reserve_part.id}/shares`, { body: { embedOrigins: [TEST_PAGE], args: ARGS } })).json.share;
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  const attempt = (body) => call(e, "POST", "/action-attempts", { secret: S2, body: { shareToken: share.token, ...body } });
  return { e, s, share, caps, attempt };
}
// A watch alert of S1's own, with a follow-up action.
async function alertOf(e, caps, { requestedBy = null } = {}) {
  const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60 } })).json.watch;
  const ws = (await e.DB.prepare("SELECT workspace_id FROM watches WHERE id=?").bind(w.id).first()).workspace_id;
  if (requestedBy) await e.DB.prepare("UPDATE watches SET requested_by=? WHERE id=?").bind(requestedBy, w.id).run();
  const eid = "wev_" + Math.random().toString(16).slice(2, 14).padEnd(12, "0");
  await e.DB.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, revision, source_time, dedupe_key, created_at) VALUES(?,?,?,?,?,?,?,?)").bind(eid, w.id, ws, 2, "7", null, "rev:" + eid, new Date().toISOString()).run();
  return eid;
}
const checkAnswer = (s, body, status = 200, headers = {}) => {
  s.extra = (u) => (u.startsWith(BASE + "/api/receipts/check") ? new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers }) : null);
};
// reuse-helpers' serve doesn't know the check link: wrap it.
function withCheck(s) {
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.startsWith(BASE + "/api/receipts/check") || u.startsWith("https://127.0.0.1")) {
      s.checks = (s.checks || 0) + 1;
      if (s.hang) return new Promise((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
      const r = s.extra?.(u);
      if (r) return r;
    }
    return inner(url, init);
  };
}

test("a verifyUrl on another origin, with a fragment, credentials or http is dropped and the receipt kept", async () => {
  const { e, attempt } = await writeShare();
  const bad = ["https://evil.example/api/receipts/check?reference=VP-1", CHECK + "#x", CHECK.replace("https://", "https://u:p@"), CHECK.replace("https://", "http://"), CHECK + "&" + "x".repeat(500), 42];
  for (const verifyUrl of bad) {
    const r = await attempt({ status: "confirmed", providerReference: "VP-1", verifyUrl });
    assert.equal(r.status, 200, r.text);
  }
  const rows = (await e.DB.prepare("SELECT verify_url FROM action_attempts").all()).results;
  assert.equal(rows.length, bad.length);
  assert.ok(rows.every((x) => x.verify_url === null));
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  assert.equal((await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].verifyUrl, CHECK);
});

test("the wallet lists confirmed and unknown attempts from shares and watches with provider and startedFrom, never cancelled", async () => {
  const { e, caps, attempt } = await writeShare();
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", summary: "Reserved 1 × battery.", verifyUrl: CHECK });
  await attempt({ status: "cancelled" });
  await attempt({ status: "failed" });
  const eid = await alertOf(e, caps, { requestedBy: "https://mendwell-agentic.vercel.app" });
  await call(e, "POST", "/action-attempts", { body: { watchEventId: eid, status: "unknown" } });
  const mine = (await call(e, "GET", "/receipts")).json.receipts;
  assert.equal(mine.length, 1);
  assert.equal(mine[0].via, "watch");
  assert.equal(mine[0].status, "unknown");
  assert.equal(mine[0].startedFrom, "mendwell-agentic.vercel.app");
  assert.equal(mine[0].provider, "VoltParts");
  assert.equal(mine[0].actionName, "reserve_part");
  const viewer = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts;
  assert.equal(viewer.length, 1);
  assert.deepEqual(
    { ...viewer[0], id: "x", createdAt: "x" },
    { id: "x", provider: "VoltParts", origin: BASE, actionName: "reserve_part", via: "share", startedFrom: null, field: null, status: "confirmed", reference: "VP-ABC123", summary: "Reserved 1 × battery.", verifyUrl: CHECK, check: null, createdAt: "x", evidence: null },
  );
});

test("a check marks valid, not_found, mismatch and unreachable", async () => {
  const { e, s, attempt } = await writeShare({}, { RECEIPT_CHECK_TIMEOUT_MS: "80" });
  withCheck(s);
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  const check = async () => (await call(e, "POST", `/receipts/${id}/check`, { secret: S2 })).json.receipt.check;
  checkAnswer(s, { ok: true, reference: "VP-ABC123", status: "reserved", kind: "reservation", demo: true });
  const valid = await check();
  assert.equal(valid.result, "valid");
  assert.equal(valid.providerStatus, "reserved");
  assert.match(valid.checkedAt, /^\d{4}-/);
  checkAnswer(s, { ok: false, reason: "Receipt not found." });
  assert.deepEqual([(await check()).result, (await check()).providerStatus], ["not_found", null]);
  checkAnswer(s, { ok: true, reference: "VP-OTHER", status: "reserved" });
  assert.equal((await check()).result, "mismatch");
  for (const [body, status, headers] of [
    ["", 302, { location: "https://elsewhere.example/" }],
    ["<html>not json</html>", 200, {}],
    ["oops", 500, {}],
    [{ ok: true, reference: "VP-ABC123", status: "x".repeat(41) }, 200, {}],
  ]) {
    checkAnswer(s, body, status, headers);
    assert.equal((await check()).result, "unreachable", String(status) + JSON.stringify(body).slice(0, 30));
  }
  s.hang = true;
  const t0 = Date.now();
  assert.equal((await check()).result, "unreachable");
  assert.ok(Date.now() - t0 < 2000);
});

test("a private-address check link is never fetched", async () => {
  const { e, s, attempt } = await writeShare();
  withCheck(s);
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  await e.DB.prepare("UPDATE action_attempts SET verify_url=?").bind("https://127.0.0.1/api/receipts/check?reference=VP-ABC123").run();
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  const r = await call(e, "POST", `/receipts/${id}/check`, { secret: S2 });
  assert.equal(r.json.receipt.check.result, "unreachable");
  assert.equal(s.checks ?? 0, 0);
});

test("a receipt without a link answers no_check_link", async () => {
  const { e, attempt } = await writeShare();
  await attempt({ status: "confirmed", providerReference: "VP-ABC123" });
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  const r = await call(e, "POST", `/receipts/${id}/check`, { secret: S2 });
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "no_check_link");
});

test("check all checks at most 20, oldest first", async () => {
  const { e, s, attempt } = await writeShare();
  withCheck(s);
  checkAnswer(s, { ok: true, reference: "VP-ABC123", status: "reserved" });
  for (let i = 0; i < 22; i++) await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  await attempt({ status: "confirmed", providerReference: "VP-NOLINK" });
  const ids = (await e.DB.prepare("SELECT id FROM action_attempts ORDER BY rowid").all()).results.map((r) => r.id);
  // The first two were checked long ago; the rest never.
  await e.DB.prepare("UPDATE action_attempts SET checked_at='2026-01-01T00:00:00.000Z' WHERE id IN (?,?)").bind(ids[0], ids[1]).run();
  const r = await call(e, "POST", "/receipts/check", { secret: S2 });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.checked, 20);
  assert.equal(s.checks, 20);
  const checked = (await e.DB.prepare("SELECT id FROM action_attempts WHERE check_result='valid'").all()).results.map((x) => x.id);
  assert.ok(!checked.includes(ids[0]) && !checked.includes(ids[1]), "the 20 never checked go before the two checked long ago");
  assert.equal(checked.length, 20);
  assert.equal(r.json.receipts.length, 23);
});

test("checks are limited per workspace per day", async () => {
  const { e, s, attempt } = await writeShare({}, { WS_RECEIPT_CHECKS_DAY: "1" });
  withCheck(s);
  checkAnswer(s, { ok: true, reference: "VP-ABC123", status: "reserved" });
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  assert.equal((await call(e, "POST", `/receipts/${id}/check`, { secret: S2 })).status, 200);
  const again = await call(e, "POST", `/receipts/${id}/check`, { secret: S2 });
  assert.equal(again.status, 429);
  assert.equal(again.json.reason, "rate_limited");
});

test("the export carries the activity chain head and every receipt", async () => {
  const { e, attempt } = await writeShare();
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  await attempt({ status: "unknown" });
  const r = await call(e, "GET", "/receipts/export", { secret: S2 });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-disposition"), 'attachment; filename="w3gent-receipts.json"');
  assert.equal(r.json.format, "w3gent-receipts-v1");
  assert.match(r.json.exportedAt, /^\d{4}-/);
  assert.equal(r.json.receipts.length, 2);
  const v = (await call(e, "GET", "/activity/verify", { secret: S2 })).json;
  assert.equal(r.json.activityChainHead, v.head);
  assert.ok(v.head);
});

test("receipt.checked and action.attempt with reference are in the verified chain", async () => {
  const { e, s, attempt } = await writeShare();
  withCheck(s);
  checkAnswer(s, { ok: true, reference: "VP-ABC123", status: "reserved" });
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  await call(e, "POST", `/receipts/${id}/check`, { secret: S2 });
  const items = (await call(e, "GET", "/activity", { secret: S2 })).json.items;
  assert.deepEqual(items.find((a) => a.kind === "action.attempt").detail.reference, "VP-ABC123");
  assert.deepEqual(items.find((a) => a.kind === "receipt.checked").detail, { origin: BASE, reference: "VP-ABC123", result: "valid" });
  assert.equal((await call(e, "GET", "/activity/verify", { secret: S2 })).json.intact, true);
});

test("another workspace's receipt is not_found", async () => {
  const { e, attempt } = await writeShare();
  await attempt({ status: "confirmed", providerReference: "VP-ABC123", verifyUrl: CHECK });
  const id = (await call(e, "GET", "/receipts", { secret: S2 })).json.receipts[0].id;
  const r = await call(e, "POST", `/receipts/${id}/check`, { secret: S1 });
  assert.equal(r.status, 404);
  assert.equal(r.json.reason, "not_found");
  assert.equal((await call(e, "GET", "/receipts", { secret: S1 })).json.receipts.length, 0);
});

test("a watch attempt stores its evidence and the receipt and export return it", async () => {
  const { e, caps } = await writeShare();
  const eid = await alertOf(e, caps);
  const evidence = { value: 3, revision: "7", sourceTime: "2026-12-01T10:00:00.000Z", declarationHash: "f".repeat(64) };
  const r = await call(e, "POST", "/action-attempts", { body: { watchEventId: eid, status: "confirmed", providerReference: "VP-77", evidence } });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual((await call(e, "GET", "/receipts")).json.receipts[0].evidence, evidence);
  assert.equal((await call(e, "GET", "/receipts")).json.receipts[0].field, "stock", "final review: the evidence names the watched field");
  assert.deepEqual((await call(e, "GET", "/receipts/export")).json.receipts[0].evidence, evidence);
  const nulls = await alertOf(e, caps);
  await call(e, "POST", "/action-attempts", { body: { watchEventId: nulls, status: "unknown", evidence: { value: null, revision: null, sourceTime: null, declarationHash: null } } });
  assert.deepEqual((await call(e, "GET", "/receipts")).json.receipts[0].evidence, { value: null, revision: null, sourceTime: null, declarationHash: null });
});

test("evidence on a share attempt, or with an object field or a 101-char string, is invalid_attempt", async () => {
  const { e, caps, attempt } = await writeShare();
  const share = await attempt({ status: "confirmed", providerReference: "VP-1", evidence: { value: 1, revision: null, sourceTime: null, declarationHash: null } });
  assert.equal(share.status, 400);
  assert.equal(share.json.reason, "invalid_attempt");
  const eid = await alertOf(e, caps);
  for (const evidence of [{ value: { x: 1 }, revision: null, sourceTime: null, declarationHash: null }, { value: 1, revision: "x".repeat(101), sourceTime: null, declarationHash: null }, { value: 1 }, "x"]) {
    const r = await call(e, "POST", "/action-attempts", { body: { watchEventId: eid, status: "confirmed", evidence } });
    assert.equal(r.status, 400, JSON.stringify(evidence));
  }
});

// Folded Plan 5 minors.
test("share controls have a daily limit", async () => {
  const { e, share } = await writeShare({}, { WS_SHARE_CONTROLS_DAY: "2" });
  assert.equal((await call(e, "POST", `/shares/${share.id}/pause`)).status, 200);
  assert.equal((await call(e, "POST", `/shares/${share.id}/resume`)).status, 200);
  const third = await call(e, "POST", `/shares/${share.id}/pause`);
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "rate_limited");
});

test("a no-op share pause or resume records nothing", async () => {
  const { e, share } = await writeShare();
  await call(e, "POST", `/shares/${share.id}/resume`);
  await call(e, "POST", `/shares/${share.id}/pause`);
  await call(e, "POST", `/shares/${share.id}/pause`);
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  assert.equal(kinds.filter((k) => k === "share.resumed").length, 0);
  assert.equal(kinds.filter((k) => k === "share.paused").length, 1);
});

test("write events on a read share are refused", async () => {
  serve({ decl: VOLT_DECL });
  const e = env();
  const { caps } = await siteWithCapabilities(e);
  const read = (await call(e, "POST", `/capabilities/${caps.get_part_availability.id}/shares`, { body: { embedOrigins: "*", args: ARGS } })).json.share;
  for (const kind of ["write_opened", "confirmed", "cancelled", "unknown"]) {
    const r = await callWorker(worker, e, "POST", `/embeds/${read.token}/events`, { body: { kind } });
    assert.equal(r.status, 400, kind);
    assert.equal(r.json.reason, "invalid_event");
  }
});

test("a booking made in chat is kept when the shop gave its own check link, once", async () => {
  const { e } = await writeShare();
  const body = { chat: true, origin: new URL(BASE).origin, action: "reserve_part", status: "confirmed", providerReference: "VP-ABC123", summary: "Reserved 1 × battery", verifyUrl: CHECK };
  const post = (b) => call(e, "POST", "/action-attempts", { body: b });
  assert.equal((await post(body)).status, 200);
  assert.equal((await post(body)).status, 409);
  const list = (await call(e, "GET", "/receipts")).json.receipts.filter((r) => r.via === "chat");
  assert.equal(list.length, 1);
  assert.equal(list[0].reference, "VP-ABC123");
  for (const bad of [{ ...body, providerReference: "X-1", verifyUrl: "https://elsewhere.example/check" }, { ...body, providerReference: "X-2", verifyUrl: undefined }, { ...body, providerReference: "X-3", status: "unknown" }, { ...body, providerReference: "X-4", origin: "javascript:alert(1)" }]) assert.equal((await post(bad)).status, 400);
});

test("a chat booking for a site this workspace never added is refused", async () => {
  const { e } = await writeShare();
  const origin = "https://stranger.example";
  const r = await call(e, "POST", "/action-attempts", { body: { chat: true, origin, action: "reserve_part", status: "confirmed", providerReference: "X-9", verifyUrl: origin + "/check?r=X-9" } });
  assert.equal(r.status, 403);
});
