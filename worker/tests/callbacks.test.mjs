// Differentiator 3: callbacks to the calling site.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { runWatches } from "../src/watch-run.js";
import { jcs } from "../src/jcs.js";
import { parseDeclaration } from "../src/declaration.js";
import { env, S1, S2, callWorker } from "./helpers.mjs";
import { serve, restoreFetch, call, VOLT_DECL, feed, BASE } from "./reuse-helpers.mjs";

const MENDWELL = "https://mendwell-agentic.vercel.app";
const decl = (events) => ({
  version: "w3gent.capabilities/v1",
  provider: { name: "Mendwell", origin: MENDWELL, network_url: MENDWELL + "/repair_service" },
  capabilities: [],
  ...(events === undefined ? {} : { events }),
});

test("a declaration may name an events endpoint on its own origin", () => {
  const r = parseDeclaration(decl({ endpoint: MENDWELL + "/api/w3gent/events" }));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.declaration.events, { endpoint: MENDWELL + "/api/w3gent/events" });
  assert.equal(parseDeclaration(decl()).declaration.events, null);
});

test("an endpoint elsewhere, without https, with credentials or extra keys is refused", () => {
  for (const events of [{ endpoint: "https://other.example/e" }, { endpoint: "http://mendwell-agentic.vercel.app/e" }, { endpoint: "https://a:b@mendwell-agentic.vercel.app/e" }, { endpoint: MENDWELL + "/e", secret: "x" }, { endpoint: 5 }, "x", null, {}])
    assert.equal(parseDeclaration(decl(events)).reason, "events", JSON.stringify(events));
});

afterEach(restoreFetch);
const VOLT = "https://voltparts-agentic.vercel.app";
const ENDPOINT = MENDWELL + "/api/w3gent/events";
const OTHER = "https://other.example";
const REF = /^cbr_[A-Za-z0-9_-]{43}$/;

// VoltParts as the provider, plus the callers' own declarations.
async function fresh({ callers = { [MENDWELL]: decl({ endpoint: ENDPOINT }) } } = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0) };
  serve(s);
  const base = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    for (const [origin, d] of Object.entries(callers)) if (String(url) === origin + "/.well-known/w3gent.json") return new Response(JSON.stringify(d), { status: 200 });
    return base(url, init);
  };
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  return { e, s, callers };
}
const start = (over = {}) => ({ provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300, requestedBy: MENDWELL, ...over });
const draft = (e, body) => call(e, "POST", "/watches/external/draft", { body });
const create = (e, body) => call(e, "POST", "/watches/external", { body });
const row = (e) => ({ ...e.DB.raw.prepare("SELECT callback_url, callback_ref FROM watches").get() });

test("the draft offers to tell the caller only when the caller declares an endpoint", async () => {
  assert.deepEqual((await draft((await fresh()).e, start())).json.draft.tell, { host: "mendwell-agentic.vercel.app" });
  const none = await fresh({ callers: {} });
  assert.equal((await draft(none.e, start())).json.draft.tell, null);
  const r = await create(none.e, start({ tell: true }));
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.callbackRef, undefined);
  assert.deepEqual(row(none.e), { callback_url: null, callback_ref: null });
});

test("ticked, the watch keeps the endpoint and a reference W3GENT made; unticked keeps nothing", async () => {
  const a = await fresh();
  const r = await create(a.e, start({ tell: true }));
  assert.match(r.json.callbackRef, REF);
  assert.equal(r.json.watch.tells, "mendwell-agentic.vercel.app");
  assert.deepEqual(row(a.e), { callback_url: ENDPOINT, callback_ref: r.json.callbackRef });
  const b = await fresh();
  const u = await create(b.e, start());
  assert.equal(u.json.callbackRef, undefined);
  assert.equal(u.json.watch.tells, null);
});

test("an existing watch gains the callback when ticked, keeps it when not, and another caller replaces it", async () => {
  const { e } = await fresh({ callers: { [MENDWELL]: decl({ endpoint: ENDPOINT }), [OTHER]: { ...decl({ endpoint: OTHER + "/e" }), provider: { name: "O", origin: OTHER, network_url: OTHER + "/n" } } } });
  await create(e, start());
  const first = (await create(e, start({ tell: true }))).json;
  assert.equal(first.existing, true);
  assert.match(first.callbackRef, REF);
  const again = (await create(e, start({ tell: true }))).json;
  assert.equal(again.callbackRef, first.callbackRef);
  assert.equal((await create(e, start())).json.callbackRef, undefined);
  assert.equal(row(e).callback_url, ENDPOINT);
  const other = (await create(e, start({ requestedBy: OTHER, tell: true }))).json;
  assert.notEqual(other.callbackRef, first.callbackRef);
  assert.equal(row(e).callback_url, OTHER + "/e");
});

test("a request can't name its own endpoint or reference", async () => {
  const { e } = await fresh();
  for (const extra of [{ callbackRef: "cbr_x" }, { endpoint: ENDPOINT }, { tell: "yes" }]) assert.equal((await create(e, start(extra))).status, 400, JSON.stringify(extra));
});

test("stopping removes the callback; another workspace can't", async () => {
  const { e } = await fresh();
  const w = (await create(e, start({ tell: true }))).json.watch;
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "DELETE", `/watches/${w.id}/callback`, { secret: S2 })).status, 404);
  const r = await call(e, "DELETE", `/watches/${w.id}/callback`);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(row(e), { callback_url: null, callback_ref: null });
});

const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const JWK = JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey));

// A watch that tells Mendwell, then the stock arrives. `answer` is what Mendwell's server does.
async function fired({ tell = true, answer = () => new Response(null, { status: 204 }) } = {}) {
  const x = await fresh();
  x.e.CALLBACK_SIGNING_JWK = JWK;
  const watch = (await create(x.e, start({ tell }))).json;
  x.s.feed = feed(3, 9);
  x.sent = [];
  const base = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url) === ENDPOINT ? (x.sent.push(init), answer(x.sent.length)) : base(url, init));
  x.at = (min) => new Date(Date.now() + min * 60000).toISOString();
  x.run = (min = 6) => runWatches(x.e.DB, x.e, x.at(min));
  return { ...x, watch };
}
const events = (e) => e.DB.raw.prepare("SELECT callback_done_at, callback_attempts FROM watch_events").all().map((r) => ({ ...r }));

test("one signed event per alert, with exactly these fields, verifiable with W3GENT's public key", async () => {
  const x = await fired();
  await x.run();
  await x.run(8);
  assert.equal(x.sent.length, 1);
  const init = x.sent[0];
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "manual");
  const body = JSON.parse(init.body);
  assert.deepEqual(Object.keys(body).sort(), ["actionName", "field", "followupAction", "id", "item", "observed", "op", "provider", "ref", "sentAt", "type", "value"]);
  assert.deepEqual([body.type, body.ref, body.provider, body.item, body.observed, body.followupAction], ["w3gent.watch.matched", x.watch.callbackRef, BASE, "BAT-PXL7A-01", 3, "reserve_part"]);
  assert.equal(init.body, jcs(body));
  const key = await callWorker(worker, x.e, "GET", "/events/key");
  assert.match(key.text, /BEGIN PUBLIC KEY/);
  assert.equal(key.headers.get("x-key-fingerprint"), init.headers["w3gent-key"]);
  const sig = Uint8Array.from(atob(init.headers["w3gent-signature"]), (c) => c.charCodeAt(0));
  assert.equal(await crypto.subtle.verify({ name: "Ed25519" }, pair.publicKey, sig, new TextEncoder().encode(init.body)), true);
  assert.ok(events(x.e)[0].callback_done_at);
});

test("nothing is sent without the tick, after stopping, or without a signing key", async () => {
  const a = await fired({ tell: false });
  await a.run();
  assert.equal(a.sent.length, 0);
  const b = await fired();
  await call(b.e, "DELETE", `/watches/${b.watch.watch.id}/callback`);
  await b.run();
  assert.equal(b.sent.length, 0);
  const c = await fired();
  delete c.e.CALLBACK_SIGNING_JWK;
  await c.run();
  assert.equal(c.sent.length, 0);
});

test("a failing or redirecting endpoint is retried with backoff and given up after five tries", async () => {
  for (const status of [500, 302]) {
    const x = await fired({ answer: () => new Response(null, { status, headers: { location: "https://elsewhere.example" } }) });
    await x.run(6);
    await x.run(6.5);
    assert.equal(x.sent.length, 1, "waits before retrying");
    for (const min of [8, 12, 20, 40, 80, 160]) await x.run(min);
    assert.equal(x.sent.length, 5);
    assert.equal(events(x.e)[0].callback_attempts, 5);
    assert.ok(events(x.e)[0].callback_done_at);
  }
});

test("410 stops the callback for good", async () => {
  const x = await fired({ answer: () => new Response(null, { status: 410 }) });
  await x.run();
  assert.deepEqual(row(x.e), { callback_url: null, callback_ref: null });
});

test("an endpoint that throws leaves the alert and the watch as they are", async () => {
  const x = await fired({ answer: () => { throw new TypeError("down"); } });
  const summary = await x.run();
  assert.equal(summary.events, 1);
  assert.equal(events(x.e).length, 1);
});

test("at most three events are sent in a run", async () => {
  const x = await fired();
  await x.run();
  const w = x.e.DB.raw.prepare("SELECT id, workspace_id FROM watches").get();
  for (let i = 0; i < 4; i++) x.e.DB.raw.prepare("INSERT INTO watch_events(id, watch_id, workspace_id, observed, dedupe_key, created_at) VALUES(?,?,?,?,?,?)").run("wev_00000000000" + i, w.id, w.workspace_id, 1, "k" + i, x.at(6));
  x.sent.length = 0;
  await x.run(7);
  assert.equal(x.sent.length, 3);
});

// Final review: a pending alert never moves to another site or a later tick.
const OTHER_DECL = { ...decl({ endpoint: OTHER + "/e" }), provider: { name: "O", origin: OTHER, network_url: OTHER + "/n" } };
const pending = async (change) => {
  const x = await fired({ answer: () => new Response(null, { status: 500 }) });
  await x.run(6);
  x.to = [];
  const base = globalThis.fetch;
  globalThis.fetch = async (url, init) => (init?.method === "POST" && /\/(e|api\/w3gent\/events)$/.test(String(url)) ? (x.to.push(String(url)), new Response(null, { status: 204 })) : String(url) === OTHER + "/.well-known/w3gent.json" ? new Response(JSON.stringify(OTHER_DECL)) : base(url, init));
  await change(x);
  x.to.length = 0;
  await x.run(20);
  return x;
};

test("an alert waiting to be retried is dropped when another caller takes over, or after Stop and a new tick", async () => {
  const a = await pending((x) => create(x.e, start({ requestedBy: OTHER, tell: true })));
  assert.deepEqual(a.to, []);
  const b = await pending(async (x) => {
    await call(x.e, "DELETE", `/watches/${x.watch.watch.id}/callback`);
    await create(x.e, start({ tell: true }));
  });
  assert.deepEqual(b.to, []);
  const same = await pending((x) => create(x.e, start({ tell: true })));
  assert.equal(same.to.length, 1, "ticking the same caller again keeps what is waiting");
});

test("a Stop that lands just before a send wins", async () => {
  const x = await fired();
  const db = x.e.DB;
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    if (sql.startsWith("UPDATE watch_events SET callback_next_at=?")) db.raw.prepare("UPDATE watches SET callback_url=NULL, callback_ref=NULL").run();
    return prepare(sql);
  };
  await x.run();
  assert.equal(x.sent.length, 0);
});
