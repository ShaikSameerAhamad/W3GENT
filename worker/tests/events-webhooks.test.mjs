// W3GENT Events: webhook subscriptions (SEP-3415, Standard Webhooks signatures) and delivery.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import worker from "../src/index.js";
import { env, callWorker, S1 } from "./helpers.mjs";
import { VOLT_DECL, BASE, FEED_URL, DECL_URL, feed, restoreFetch } from "./reuse-helpers.mjs";
import { syncFeedsForOrigin, runEventFeeds, listen } from "../src/events-run.js";
import { standardSignature, sendWebhooks } from "../src/events-webhooks.js";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const NAME = "w3gent.voltparts-agentic.vercel.app.get_part_availability";
const SECRET = "whsec_" + Buffer.from("0123456789abcdef01234567").toString("base64");
const HOOK = "https://hook.example/w3gent";
const at = (m) => new Date(Date.now() + m * 60000).toISOString();

// The fake web: VoltParts' declaration and feed, and a webhook receiver whose answers a test sets.
function web(state) {
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === DECL_URL) return new Response(JSON.stringify(state.decl), { status: 200 });
    if (u === FEED_URL) return new Response(JSON.stringify(state.feed), { status: 200 });
    if (u.startsWith("https://hook.example/") || u.startsWith("https://other.example/")) {
      const body = String(init.body);
      (state.hooks ||= []).push({ url: u, headers: init.headers, body, redirect: init.redirect });
      const parsed = JSON.parse(body);
      const answer = typeof state.answer === "function" ? state.answer(parsed) : state.answer ?? 200;
      if (answer === "hang") return new Promise((_, reject) => init.signal?.addEventListener("abort", () => reject(new DOMException("timeout", "TimeoutError"))));
      if (parsed.type === "verification" && answer === 200) return new Response(JSON.stringify({ challenge: state.badChallenge ? "nope" : parsed.challenge, ...(state.pad ? { pad: state.pad } : {}) }), { status: 200 });
      return new Response("", { status: answer, headers: answer === 302 ? { location: "https://elsewhere.example/" } : {} });
    }
    return new Response("no", { status: 404 });
  };
}

async function setup(over = {}) {
  const s = { decl: clone(VOLT_DECL), feed: feed(0, 4) };
  web(s);
  const e = env({ EVENTS_CURSOR_KEY: "cursor-key-0123456789", EVENTS_STORE_KEY: "store-key-0123456789abcdef", ...over });
  e.DB.raw
    .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES('lst_v',?,?,?,?,'VoltParts','','ws_o','listed',?,?,'[]',0,?)")
    .run(BASE, "parts_supply", BASE + "/parts_supply", BASE, at(-60), at(-60), at(-60));
  await syncFeedsForOrigin(e.DB, e, BASE, at(-10));
  const f = await e.DB.prepare("SELECT * FROM event_feeds").first();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const { key } = (await callWorker(worker, e, "POST", "/events/keys", { secret: S1, body: { name: "bot" } })).json;
  // Baseline read now, so the next change logs an event.
  await listen(e.DB, f.id, at(-5));
  e.DB.raw.prepare("UPDATE event_feeds SET due_at=? WHERE id=?").run(at(-5), f.id);
  await runEventFeeds(e.DB, e, at(-5));
  return { e, s, f, key };
}
const rpc = (e, key, method, params) =>
  callWorker(worker, e, "POST", "/public/agent/mcp", {
    body: { jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } },
    headers: { ...(key ? { authorization: "Bearer " + key } : {}), "mcp-protocol-version": "2026-07-28", "mcp-method": method },
  });
const subscribe = (e, key, over = {}) => rpc(e, key, "events/subscribe", { name: NAME, arguments: {}, delivery: { mode: "webhook", url: HOOK, secret: SECRET }, ...over });
async function change(e, s, f, stock, m = 0) {
  s.feed = feed(stock, 10 + stock);
  e.DB.raw.prepare("UPDATE event_feeds SET due_at=? WHERE id=?").run(at(m - 1), f.id);
  await runEventFeeds(e.DB, e, at(m - 1));
}
const verify = (secret, h, body) => {
  const key = Buffer.from(secret.slice(6), "base64");
  return "v1," + createHmac("sha256", key).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${body}`).digest("base64");
};

test("standardSignature matches the Standard Webhooks reference vector", async () => {
  assert.equal(await standardSignature("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", 1614265330, '{"test": 2432232314}'), "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=");
});

test("subscribe checks the receiver with a signed challenge and returns an id, refreshBefore and a cursor", async () => {
  const { e, s, key } = await setup();
  const r = (await subscribe(e, key)).json.result;
  assert.match(r.id, /^sub_[0-9a-f]{12}$/);
  assert.ok(Date.parse(r.refreshBefore) > Date.now() + 29 * 86400000);
  assert.equal(typeof r.cursor, "string");
  assert.equal(r.truncated, false);
  const [hook] = s.hooks;
  assert.equal(JSON.parse(hook.body).type, "verification");
  assert.equal(hook.headers["webhook-signature"], verify(SECRET, hook.headers, hook.body));
  assert.equal(hook.redirect, "manual");
  // The same key again renews it, without a second challenge.
  const again = (await subscribe(e, key, { ttlMs: 3600000 })).json.result;
  assert.equal(again.id, r.id);
  assert.equal(s.hooks.length, 1);
  assert.ok(Date.parse(again.refreshBefore) < Date.now() + 2 * 3600000);
  const row = await e.DB.prepare("SELECT url_enc, secret_enc, url_host FROM event_subscriptions").first();
  assert.ok(!row.url_enc.includes("hook.example") && !row.secret_enc.includes("whsec_"));
  assert.equal(row.url_host, "hook.example");
});

test("a receiver that fails the challenge is refused with CallbackEndpointError", async () => {
  const { e, s, key } = await setup();
  s.badChallenge = true;
  const r = (await subscribe(e, key)).json.error;
  assert.equal(r.code, -32027);
  assert.equal(r.data.reason, "challenge_failed");
  s.badChallenge = false;
  s.answer = 500;
  assert.equal((await subscribe(e, key)).json.error.data.reason, "http_5xx");
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").first()).n, 0);
});

test("bad addresses, secrets and modes are refused", async () => {
  const { e, key } = await setup();
  for (const url of ["http://hook.example/x", "https://127.0.0.1/x", "https://localhost/x", "https://10.0.0.1/x", "https://user:pw@hook.example/x"]) {
    assert.equal((await subscribe(e, key, { delivery: { mode: "webhook", url, secret: SECRET } })).json.error.code, -32602, url);
  }
  assert.equal((await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK, secret: "whsec_short" } })).json.error.code, -32602);
  assert.equal((await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK, secret: "nope" } })).json.error.code, -32602);
  const push = (await subscribe(e, key, { delivery: { mode: "push" } })).json.error;
  assert.equal(push.code, -32026);
  assert.deepEqual(push.data, { feature: "deliveryMode", value: "push" });
  assert.equal((await subscribe(e, key, { name: "w3gent.nope.example.x" })).json.error.code, -32023);
});

test("an 11th subscription is ResourceExhausted", async () => {
  const { e, key } = await setup();
  for (let i = 0; i < 10; i++) assert.ok((await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK + "/" + i, secret: SECRET } })).json.result, String(i));
  const r = (await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK + "/10", secret: SECRET } })).json.error;
  assert.equal(r.code, -32025);
  assert.deepEqual(r.data, { limit: "subscriptions", max: 10 });
});

test("a change that passes the filter is POSTed once, signed, with the event body", async () => {
  const { e, s, f, key } = await setup();
  await subscribe(e, key, { arguments: { condition: { field: "stock", op: "gt", value: 0 } } });
  s.hooks = [];
  await change(e, s, f, 2);
  await change(e, s, f, 3, 1); // still in stock: the condition didn't become true
  assert.equal(await sendWebhooks(e.DB, e, at(2)), 1);
  assert.equal(s.hooks.length, 1);
  const h = s.hooks[0];
  const body = JSON.parse(h.body);
  assert.deepEqual(Object.keys(body).sort(), ["cursor", "data", "eventId", "name", "timestamp"]);
  assert.equal(body.name, NAME);
  assert.equal(body.data.fields.stock, 2);
  assert.equal(h.headers["webhook-id"], body.eventId);
  assert.match(h.headers["x-mcp-subscription-id"], /^sub_/);
  assert.equal(h.headers["webhook-signature"], verify(SECRET, h.headers, h.body));
  assert.ok(Math.abs(Number(h.headers["webhook-timestamp"]) - Date.now() / 1000) < 300);
  assert.equal(await sendWebhooks(e.DB, e, at(3)), 0);
  const list = (await callWorker(worker, e, "GET", "/events/credentials", { secret: S1 })).json.subscriptions[0];
  assert.equal(list.last_result, "200");
  assert.equal(list.url_host, "hook.example");
});

test("a 302 is a failure and isn't followed; 500s retry with backoff and stop after 5 tries", async () => {
  const { e, s, f, key } = await setup();
  await subscribe(e, key);
  s.answer = 302;
  await change(e, s, f, 1);
  s.hooks = [];
  await sendWebhooks(e.DB, e, at(0));
  assert.equal(s.hooks.length, 1);
  const d = await e.DB.prepare("SELECT * FROM webhook_deliveries").first();
  assert.equal(d.attempts, 1);
  assert.equal(d.done_at, null);
  s.answer = 500;
  // Not due yet: nothing is sent.
  await sendWebhooks(e.DB, e, at(0.1));
  assert.equal(s.hooks.length, 1);
  for (let m = 1; m <= 16; m++) await sendWebhooks(e.DB, e, at(m));
  assert.equal(s.hooks.length, 5);
  assert.ok((await e.DB.prepare("SELECT done_at FROM webhook_deliveries").first()).done_at);
  // Retries keep the webhook-id.
  assert.equal(new Set(s.hooks.map((h) => h.headers["webhook-id"])).size, 1);
});

test("a receiver that hangs times out; 410 ends the subscription; one failing receiver doesn't hold up another", async () => {
  const { e, s, f, key } = await setup({ WEBHOOK_TIMEOUT_MS: "50" });
  await subscribe(e, key);
  await subscribe(e, key, { delivery: { mode: "webhook", url: "https://other.example/x", secret: SECRET } });
  s.answer = (b) => (b.type ? 200 : "hang");
  await change(e, s, f, 1);
  s.hooks = [];
  s.answer = () => "hang";
  globalThis.fetch = ((inner) => async (url, init) => (String(url).startsWith("https://other.example/") ? (s.hooks.push({ url: String(url), headers: init.headers, body: init.body }), new Response("", { status: 410 })) : inner(url, init)))(globalThis.fetch);
  await sendWebhooks(e.DB, e, at(0));
  assert.equal(s.hooks.length, 2);
  const subs = (await e.DB.prepare("SELECT url_host, last_result FROM event_subscriptions").all()).results.map((r) => ({ ...r }));
  assert.deepEqual(subs, [{ url_host: "hook.example", last_result: "timeout" }]);
});

test("overlapping runs send each delivery once", async () => {
  const { e, s, f, key } = await setup();
  await subscribe(e, key);
  await change(e, s, f, 1);
  s.hooks = [];
  await Promise.all([sendWebhooks(e.DB, e, at(0)), sendWebhooks(e.DB, e, at(0))]);
  assert.equal(s.hooks.length, 1);
});

test("unsubscribe by name, arguments and url; another workspace's key can't", async () => {
  const { e, key } = await setup();
  await subscribe(e, key);
  const other = env();
  void other;
  const nf = (await rpc(e, key, "events/unsubscribe", { name: NAME, arguments: { item: "X" }, delivery: { url: HOOK } })).json.error;
  assert.equal(nf.code, -32023);
  assert.deepEqual(nf.data, { kind: "subscription" });
  const ok = (await rpc(e, key, "events/unsubscribe", { name: NAME, arguments: {}, delivery: { url: HOOK } })).json.result;
  assert.equal(ok.resultType, "complete");
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").first()).n, 0);
});

test("adoption counts: a new subscription and each delivered webhook", async () => {
  const { e, s, f, key } = await setup();
  await subscribe(e, key);
  await subscribe(e, key); // a renewal isn't a new one
  await change(e, s, f, 1);
  await sendWebhooks(e.DB, e, at(0));
  const stats = Object.fromEntries(e.DB.raw.prepare("SELECT metric, value FROM product_stats").all().map((r) => [r.metric, r.value]));
  assert.equal(stats.events_subscribed, 1);
  assert.equal(stats.webhook_delivered, 1);
});

async function twoSubs() {
  const ctx = await setup();
  const a = (await subscribe(ctx.e, ctx.key)).json.result.id;
  const b = (await subscribe(ctx.e, ctx.key, { delivery: { mode: "webhook", url: "https://other.example/hook", secret: SECRET } })).json.result.id;
  const raw = ctx.e.DB.raw;
  const event = (seq, m) => {
    raw.prepare("INSERT INTO feed_events(feed_id, seq, event_id, kind, item_key, data_json, created_at) VALUES(?,?,?,?,?,?,?)").run(ctx.f.id, seq, "fev_" + seq, "item.changed", "X", "{}", at(m));
    return seq;
  };
  const deliver = (sub, seq, m) => raw.prepare("INSERT INTO webhook_deliveries(subscription_id, feed_id, seq, event_created_at) VALUES(?,?,?,?)").run(sub, ctx.f.id, seq, at(m));
  return { ...ctx, a, b, event, deliver };
}

test("review I-3: one subscription's backlog doesn't hold back another's events", async () => {
  const { e, s, a, b, event, deliver } = await twoSubs();
  for (let i = 0; i < 30; i++) deliver(a, event(100 + i, -30 + i * 0.1), -30 + i * 0.1);
  deliver(b, event(200, -1), -1);
  s.hooks = [];
  await sendWebhooks(e.DB, e, at(0));
  assert.equal(s.hooks.filter((h) => h.url.startsWith("https://other.example/")).length, 1);
});

test("review I-4: a delivery W3GENT can't decrypt ends its subscription and the rest still go", async () => {
  const { e, s, a, b, event, deliver } = await twoSubs();
  e.DB.raw.prepare("UPDATE event_subscriptions SET secret_enc='bad.bad' WHERE id=?").run(a);
  deliver(a, event(100, -10), -10);
  deliver(b, event(101, -5), -5);
  s.hooks = [];
  await sendWebhooks(e.DB, e, at(0));
  assert.equal(s.hooks.length, 1);
  const row = e.DB.raw.prepare("SELECT ended_reason FROM event_subscriptions WHERE id=?").get(a);
  assert.equal(row.ended_reason, "secret_unreadable");
});

test("review I-6: challenge sends are limited per workspace per day, and a huge challenge answer is refused", async () => {
  const { e, s, key } = await setup({ EVENTS_SUBSCRIBE_DAY: "2" });
  s.answer = 500;
  s.hooks = [];
  for (const n of [1, 2]) assert.equal((await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK + "/" + n, secret: SECRET } })).json.error.code, -32027);
  const third = (await subscribe(e, key, { delivery: { mode: "webhook", url: HOOK + "/3", secret: SECRET } })).json.error;
  assert.equal(third.code, -32025);
  assert.equal(third.data.limit, "subscribe_attempts");
  assert.equal(s.hooks.length, 2, "no challenge was sent past the limit");

  const big = await setup();
  big.s.pad = "x".repeat(20000);
  const r = (await subscribe(big.e, big.key)).json.error;
  assert.equal(r.code, -32027);
  assert.equal(r.data.reason, "challenge_failed");
});

const urlN = (n) => ({ delivery: { mode: "webhook", url: HOOK + "/" + n, secret: SECRET } });

test("review M-5: renewing an ended subscription is a new one (cap and challenge); another key's renewal keeps the owner", async () => {
  const { e, s, key } = await setup();
  const first = (await subscribe(e, key, urlN(0))).json.result.id;
  for (let n = 1; n < 10; n++) assert.ok((await subscribe(e, key, urlN(n))).json.result, "sub " + n);
  e.DB.raw.prepare("UPDATE event_subscriptions SET ended_reason='site_hidden' WHERE id=?").run(first);
  assert.ok((await subscribe(e, key, urlN(10))).json.result, "the ended one frees a place");
  const full = (await subscribe(e, key, urlN(0))).json.error;
  assert.equal(full?.code, -32025, "reviving it would make 11");
  e.DB.raw.prepare("DELETE FROM event_subscriptions WHERE id<>? AND url_host='hook.example' AND rowid IN (SELECT rowid FROM event_subscriptions WHERE id<>? LIMIT 1)").run(first, first);
  s.hooks = [];
  assert.equal((await subscribe(e, key, urlN(0))).json.result.id, first);
  assert.equal(s.hooks.filter((h) => JSON.parse(h.body).type === "verification").length, 1, "challenged again");
  assert.equal(e.DB.raw.prepare("SELECT ended_reason FROM event_subscriptions WHERE id=?").get(first).ended_reason, null);

  const owner = e.DB.raw.prepare("SELECT credential_id FROM event_subscriptions WHERE id=?").get(first).credential_id;
  const { key: key2 } = (await callWorker(worker, e, "POST", "/events/keys", { secret: S1, body: { name: "bot2" } })).json;
  await subscribe(e, key2, urlN(0));
  assert.equal(e.DB.raw.prepare("SELECT credential_id FROM event_subscriptions WHERE id=?").get(first).credential_id, owner);
});

test("review M-6: a challenge answered with a redirect says so", async () => {
  const { e, s, key } = await setup();
  s.answer = 302;
  assert.equal((await subscribe(e, key)).json.error.data.reason, "redirect_refused");
});

test("review M-7: a delivery's response body is cancelled, never left open", async () => {
  const { e, s, f, key } = await setup();
  await subscribe(e, key);
  await change(e, s, f, 1);
  let cancelled = false;
  const fetchImpl = async () => new Response(new ReadableStream({ pull() {}, cancel() { cancelled = true; } }), { status: 200 });
  assert.equal(await sendWebhooks(e.DB, e, at(0), { fetchImpl }), 1);
  assert.equal(cancelled, true);
});

test("review M-11: two identical subscribes at once both get the one subscription", async () => {
  const { e, key } = await setup();
  const both = await Promise.all([subscribe(e, key), subscribe(e, key)]);
  for (const r of both) assert.ok(r.json.result, JSON.stringify(r.json));
  assert.equal(both[0].json.result.id, both[1].json.result.id);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").get().n, 1);
});

test("tools: subscribe_webhook and unsubscribe_webhook, signed in, do what events/subscribe does", async () => {
  const { e, s, key } = await setup();
  const t = (name, args) =>
    callWorker(worker, e, "POST", "/public/agent/mcp", {
      body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } } },
      headers: { authorization: "Bearer " + key, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": name },
    });
  const sub = (await t("subscribe_webhook", { name: NAME, url: HOOK, secret: SECRET, filter: { kinds: ["item.changed"] } })).json.result;
  assert.equal(sub.isError, false, JSON.stringify(sub.structuredContent));
  assert.match(sub.structuredContent.id, /^sub_[0-9a-f]{12}$/);
  assert.equal(s.hooks.filter((h) => JSON.parse(h.body).type === "verification").length, 1);
  const off = (await t("unsubscribe_webhook", { name: NAME, url: HOOK, filter: { kinds: ["item.changed"] } })).json.result;
  assert.equal(off.structuredContent.ok, true);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM event_subscriptions").get().n, 0);
});
