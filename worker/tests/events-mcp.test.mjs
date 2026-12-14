// W3GENT Events on /mcp: events/list and events/poll (SEP-3415), no sign-in, 2026-07-28 only.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { handleMcp } from "../src/mcp.js";
import { env } from "./helpers.mjs";
import { serve, restoreFetch, VOLT_DECL, BASE, feed } from "./reuse-helpers.mjs";
import { syncFeedsForOrigin, runEventFeeds, listen } from "../src/events-run.js";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const NAME = "w3gent.voltparts-agentic.vercel.app.get_part_availability";
const V = "2026-07-28";

async function setup({ envOver = {} } = {}) {
  const s = { decl: clone(VOLT_DECL), feed: feed(0, 4) };
  serve(s);
  const e = env({ EVENTS_CURSOR_KEY: "cursor-key-0123456789", ...envOver });
  e.DB.raw
    .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES('lst_v',?,?,?,?,'VoltParts','','ws_o','listed',?,?,'[]',0,?)")
    .run(BASE, "parts_supply", BASE + "/parts_supply", BASE, "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z", "2026-12-01T00:00:00.000Z");
  await syncFeedsForOrigin(e.DB, e, BASE, new Date(Date.now() - 120000).toISOString());
  const f = await e.DB.prepare("SELECT * FROM event_feeds").first();
  return { e, s, f };
}
// Logs `n` changes on the feed now (baseline first, then stock 1..n).
async function changes(e, s, f, n) {
  const now = Date.now();
  await listen(e.DB, f.id, new Date(now - 100 * 60000).toISOString());
  e.DB.raw.prepare("UPDATE event_feeds SET due_at=?, min_poll=60 WHERE id=?").run(new Date(now - 100 * 60000).toISOString(), f.id);
  await runEventFeeds(e.DB, e, new Date(now - 100 * 60000).toISOString());
  for (let i = 1; i <= n; i++) {
    s.feed = feed(i, 4 + i);
    e.DB.raw.prepare("UPDATE event_feeds SET due_at=?, listen_until=? WHERE id=?").run(new Date(now - (100 - i) * 60000).toISOString(), new Date(now + 60000).toISOString(), f.id);
    await runEventFeeds(e.DB, e, new Date(now - (100 - i) * 60000).toISOString());
  }
}

const call = async (e, method, params = {}, { version = V, headers = {} } = {}) => {
  const body = { jsonrpc: "2.0", id: 1, method, params: version === V ? { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": V, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/events": {} } } } } : params };
  const h = { "content-type": "application/json", "mcp-protocol-version": version, ...(version === V ? { "mcp-method": method } : {}), ...(params.name && version === V ? { "mcp-name": params.name } : {}), ...headers };
  const res = await handleMcp(new Request("https://worker.test/public/agent/mcp", { method: "POST", headers: h, body: JSON.stringify(body) }), { db: e.DB, env: e, ip: "203.0.113.9", now: new Date().toISOString() });
  return { status: res.status, headers: res.headers, json: await res.json() };
};

test("server/discover advertises the events extension", async () => {
  const { e } = await setup();
  const r = await call(e, "server/discover");
  assert.deepEqual(r.json.result.capabilities.extensions, { "io.modelcontextprotocol/events": {} });
});

test("events/list lists one event per listed watchable action, with schemas and delivery modes", async () => {
  const { e } = await setup();
  const r = await call(e, "events/list");
  assert.equal(r.json.result.resultType, "complete");
  assert.equal(r.json.result.events.length, 1);
  const ev = r.json.result.events[0];
  assert.equal(ev.name, NAME);
  assert.deepEqual(ev.delivery, ["poll", "webhook"]);
  assert.match(ev.description, /^VoltParts/);
  assert.match(ev.description, /Site's own words:/);
  assert.deepEqual(ev.inputSchema.properties.condition.properties.field.enum, ["stock", "price", "revision"]);
  assert.equal(ev.payloadSchema.type, "object");
});

test("events/list leaves out an ended feed", async () => {
  const { e, f } = await setup();
  e.DB.raw.prepare("UPDATE event_feeds SET ended_at='2026-12-01T00:00:00.000Z' WHERE id=?").run(f.id);
  assert.equal((await call(e, "events/list")).json.result.events.length, 0);
});

test("a null cursor returns no events, a fresh cursor, and starts listening", async () => {
  const { e, f } = await setup();
  const r = await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null });
  assert.deepEqual(r.json.result.events, []);
  assert.equal(typeof r.json.result.cursor, "string");
  assert.equal(r.json.result.truncated, false);
  assert.equal(r.json.result.hasMore, false);
  assert.equal(r.json.result.nextPollMs, 60000);
  assert.ok(Date.parse((await e.DB.prepare("SELECT listen_until FROM event_feeds WHERE id=?").bind(f.id).first()).listen_until) > Date.now());
});

test("a poll from a cursor returns what changed since, each event with its own cursor", async () => {
  const { e, s, f } = await setup();
  const start = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result.cursor;
  await changes(e, s, f, 2);
  const r = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: start })).json.result;
  assert.equal(r.events.length, 2);
  const [a] = r.events;
  assert.match(a.eventId, /^fev_/);
  assert.equal(a.name, NAME);
  assert.equal(a.data.kind, "item.changed");
  assert.equal(a.data.item, "BAT-PXL7A-01");
  assert.deepEqual(a.data.previous, { stock: 0, revision: 4 });
  assert.ok(a.timestamp && a.cursor);
  assert.equal(r.cursor, r.events[1].cursor);
  const again = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: r.cursor })).json.result;
  assert.deepEqual(again.events, []);
});

test("60 events come back 50 at a time; maxEvents lowers it", async () => {
  const { e, s, f } = await setup();
  const start = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result.cursor;
  await changes(e, s, f, 60);
  const r = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: start })).json.result;
  assert.equal(r.events.length, 50);
  assert.equal(r.hasMore, true);
  const small = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: start, maxEvents: 5 })).json.result;
  assert.equal(small.events.length, 5);
});

test("arguments filter: a condition fires only when it becomes true", async () => {
  const { e, s, f } = await setup();
  const start = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result.cursor;
  await changes(e, s, f, 3);
  const r = (await call(e, "events/poll", { name: NAME, arguments: { condition: { field: "stock", op: "gt", value: 0 } }, cursor: start })).json.result;
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].data.fields.stock, 1);
  // The cursor still moves past the events that didn't match.
  const again = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: r.cursor })).json.result;
  assert.equal(again.events.length, 0);
});

test("maxAgeMs with a null cursor replays recent events", async () => {
  const { e, s, f } = await setup();
  await changes(e, s, f, 2);
  const r = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null, maxAgeMs: 7 * 86400000 })).json.result;
  assert.equal(r.events.length, 2);
});

test("a cursor for another feed, a forged one, or one older than the log is truncated", async () => {
  const { e, s, f } = await setup();
  const { signCursor } = await import("../src/events-core.js");
  await changes(e, s, f, 2);
  for (const cursor of [await signCursor(e, "ef_other", 0), "abc.def"]) {
    const r = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor })).json.result;
    assert.equal(r.truncated, true);
    assert.deepEqual(r.events, []);
    assert.equal(typeof r.cursor, "string");
  }
  e.DB.raw.prepare("DELETE FROM feed_events WHERE seq=1").run();
  const old = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: await signCursor(e, f.id, 0) })).json.result;
  assert.equal(old.truncated, true);
  assert.equal(old.events.length, 1);
});

test("bad arguments are InvalidParams; an unknown event is NotFound", async () => {
  const { e } = await setup();
  assert.equal((await call(e, "events/poll", { name: NAME, arguments: { condition: { field: "colour", op: "gt", value: 1 } }, cursor: null })).json.error.code, -32602);
  assert.equal((await call(e, "events/poll", { name: NAME, arguments: { extra: 1 }, cursor: null })).json.error.code, -32602);
  const nf = (await call(e, "events/poll", { name: "w3gent.nope.example.x", arguments: {}, cursor: null })).json.error;
  assert.equal(nf.code, -32023);
  assert.deepEqual(nf.data, { kind: "event" });
});

test("2025 clients get Method not found; events/stream is Method not found", async () => {
  const { e } = await setup();
  assert.equal((await call(e, "events/list", {}, { version: "2025-11-25" })).json.error.code, -32601);
  assert.equal((await call(e, "events/stream", { name: NAME, arguments: {} })).json.error.code, -32601);
});

test("events/subscribe without a principal is Forbidden", async () => {
  const { e } = await setup();
  const r = await call(e, "events/subscribe", { name: NAME, arguments: {}, delivery: { mode: "webhook", url: "https://hook.example/x", secret: "whsec_" + "A".repeat(32) } });
  assert.equal(r.json.error.code, -32024);
});

test("a poll the rate limit refuses is ResourceExhausted; without the binding it falls back to a daily count", async () => {
  const { e } = await setup({ envOver: { EVENTS_POLL_LIMIT: { limit: async () => ({ success: false }) } } });
  const r = await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null });
  assert.equal(r.json.error.code, -32025);
  const { e: e2 } = await setup({ envOver: { EVENTS_POLL_IP_DAY: "1" } });
  assert.ok((await call(e2, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result);
  assert.equal((await call(e2, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.error.code, -32025);
});

test("an Mcp-Name header that doesn't match the event name is a header mismatch", async () => {
  const { e } = await setup();
  const r = await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null }, { headers: { "mcp-name": "other" } });
  assert.equal(r.status, 400);
  assert.equal(r.json.error.code, -32020);
});

test("review I-1: a cursor older than a fully pruned log is truncated", async () => {
  const { e, s, f } = await setup();
  const { signCursor } = await import("../src/events-core.js");
  await changes(e, s, f, 1);
  e.DB.raw.prepare("DELETE FROM feed_events").run();
  const r = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: await signCursor(e, f.id, 0) })).json.result;
  assert.equal(r.truncated, true);
  // The fresh cursor it hands back is not truncated again.
  const again = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: r.cursor })).json.result;
  assert.equal(again.truncated, false);
});

test("review I-2: a feed rebuilt by a changed declaration truncates older cursors, not fresh ones", async () => {
  const { e, s, f } = await setup();
  await changes(e, s, f, 1);
  const before = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result.cursor;
  const cap = s.decl.capabilities.find((c) => c.watch);
  cap.watch.safe_fields = cap.watch.safe_fields.filter((x) => x.name !== "price");
  await syncFeedsForOrigin(e.DB, e, BASE, new Date().toISOString());
  const old = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: before })).json.result;
  assert.equal(old.truncated, true);
  const fresh = (await call(e, "events/poll", { name: NAME, arguments: {}, cursor: null })).json.result.cursor;
  assert.equal((await call(e, "events/poll", { name: NAME, arguments: {}, cursor: fresh })).json.result.truncated, false);
});

// Chat clients (ChatGPT's chat among them) call MCP tools only: Events is offered as tools too.
const tool = async (e, name, args = {}) => (await call(e, "tools/call", { name, arguments: args })).json.result;

test("tools: list_events names each event with its fields, from the same list as events/list", async () => {
  const { e } = await setup();
  const r = await tool(e, "list_events");
  assert.equal(r.isError, false);
  assert.deepEqual(r.structuredContent.events.map((x) => x.name), [NAME]);
  assert.ok(r.structuredContent.events[0].fields.includes("stock"));
  assert.match(r.structuredContent.nextStep, /poll_events/);
});

test("tools: poll_events shows the last day's changes without a cursor, then only newer ones", async () => {
  const { e, s, f } = await setup();
  await changes(e, s, f, 2);
  const first = (await tool(e, "poll_events", { name: NAME })).structuredContent;
  assert.equal(first.ok, true);
  assert.equal(first.events.length, 2);
  assert.equal(first.events[0].kind, "item.changed");
  assert.equal(typeof first.cursor, "string");
  const next = (await tool(e, "poll_events", { name: NAME, cursor: first.cursor })).structuredContent;
  assert.equal(next.events.length, 0);
  const filtered = (await tool(e, "poll_events", { name: NAME, sinceHours: 24, filter: { condition: { field: "stock", op: "gte", value: 2 } } })).structuredContent;
  assert.equal(filtered.events.length, 1);
});

test("tools: a wrong event name or argument is a plain refusal; webhooks need sign-in", async () => {
  const { e } = await setup();
  const bad = await tool(e, "poll_events", { name: "w3gent.nope.example.x" });
  assert.equal(bad.isError, true);
  assert.equal(bad.structuredContent.reason, "unknown_event");
  assert.equal((await tool(e, "poll_events", { name: NAME, sinceHours: 500 })).structuredContent.reason, "invalid_arguments");
  const anon = await tool(e, "subscribe_webhook", { name: NAME, url: "https://hook.example/x", secret: "whsec_" + Buffer.from("0123456789abcdef01234567").toString("base64") });
  assert.equal(anon.isError, true);
  assert.equal(anon.structuredContent.reason, "sign_in_required");
});

// A demo can't wait for the once-a-minute reader: a poll reads the site itself when the feed is due
// (never sooner than the site's own min_poll), so a change made a moment ago shows on the first ask.
test("a poll reads a due feed first, so a fresh change shows at once; a feed read just now isn't read again", async () => {
  const { e, s, f } = await setup();
  await changes(e, s, f, 0);
  // Nobody listening for a while; the site changed in the meantime.
  e.DB.raw.prepare("UPDATE event_feeds SET listen_until=?, due_at=? WHERE id=?").run(new Date(Date.now() - 30 * 60000).toISOString(), new Date(Date.now() - 20 * 60000).toISOString(), f.id);
  s.feed = feed(7, 11);
  const first = (await tool(e, "poll_events", { name: NAME, sinceHours: 1 })).structuredContent;
  assert.equal(first.events.length, 1, JSON.stringify(first));
  assert.equal(first.events[0].fields.stock, 7);
  // Read just now: the next poll within min_poll doesn't fetch again.
  let fetched = 0;
  const real = globalThis.fetch;
  globalThis.fetch = async (...a) => (fetched++, real(...a));
  s.feed = feed(9, 12);
  const again = (await tool(e, "poll_events", { name: NAME, cursor: first.cursor })).structuredContent;
  globalThis.fetch = real;
  assert.equal(fetched, 0);
  assert.equal(again.events.length, 0);
});
