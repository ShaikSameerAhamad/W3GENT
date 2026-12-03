// Differentiator 3: callbacks to the calling site.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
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
