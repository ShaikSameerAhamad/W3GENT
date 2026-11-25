import { test } from "node:test";
import assert from "node:assert/strict";
import { captureCapabilities, CAPTURE_PURPOSE, declarationStatus } from "../src/lib/agentic/capture.js";

const SITE = { networkUrl: "https://shop.test/fixture_shop", origin: "https://shop.test" };
const MANIFEST = { brand: "Fixture shop", networks: [{ name: "fixture_shop" }], actions: { version: 1, bridge: "./bridge/action-bridge.html" }, w3gent: { version: "w3gent.capabilities/v1", capabilities: [] } };
const CATALOG = [{ name: "get_stock", description: "Live stock.", effect: "read", availability: "bridge", inputSchema: { type: "object" }, extra: "dropped" }];

function web(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (r === undefined) return new Response("no", { status: 404 });
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r), { status: 200 });
  };
  return { calls, fetchImpl };
}
function fakeClient({ catalog = CATALOG, fail = false } = {}) {
  const log = [];
  class Client {
    constructor(url, brand) {
      log.push({ url, brand });
    }
    async connect(popup) {
      log.push({ connect: popup });
      if (fail) throw new Error("Action bridge unavailable.");
    }
    async request(type) {
      log.push({ request: type });
      return catalog;
    }
    dispose() {
      log.push({ dispose: true });
    }
  }
  return { Client, log };
}
const yes = async () => true;

test("capture asks consent before any fetch", async () => {
  const order = [];
  const w = web({ "https://shop.test/agent-manifest.json": MANIFEST });
  const ask = async (origin, purpose) => (order.push(["ask", origin, purpose, w.calls.length]), true);
  await captureCapabilities(SITE, { ask, fetchImpl: w.fetchImpl, Client: fakeClient().Client });
  assert.deepEqual(order, [["ask", "https://shop.test", CAPTURE_PURPOSE, 0]]);
  assert.equal(CAPTURE_PURPOSE, "read which actions it shares");
  assert.equal(w.calls[0].url, "https://shop.test/agent-manifest.json");
  assert.equal(w.calls[0].init.credentials, "omit");
});

test("a declined card sends nothing", async () => {
  const w = web({ "https://shop.test/agent-manifest.json": MANIFEST });
  const c = fakeClient();
  const r = await captureCapabilities(SITE, { ask: async () => false, fetchImpl: w.fetchImpl, Client: c.Client });
  assert.deepEqual(r, { ok: false, reason: "consent_denied" });
  assert.equal(w.calls.length, 0);
  assert.equal(c.log.length, 0);
});

test("a bridge path on another origin is no_bridge; no bridge at all too", async () => {
  const other = web({ "https://shop.test/agent-manifest.json": { ...MANIFEST, actions: { version: 1, bridge: "https://evil.test/bridge.html" } } });
  assert.equal((await captureCapabilities(SITE, { ask: yes, fetchImpl: other.fetchImpl, Client: fakeClient().Client })).reason, "no_bridge");
  const none = web({ "https://shop.test/agent-manifest.json": { ...MANIFEST, actions: undefined } });
  assert.equal((await captureCapabilities(SITE, { ask: yes, fetchImpl: none.fetchImpl, Client: fakeClient().Client })).reason, "no_bridge");
  assert.equal((await captureCapabilities(SITE, { ask: yes, fetchImpl: web({}).fetchImpl, Client: fakeClient().Client })).reason, "manifest_unavailable");
  const down = fakeClient({ fail: true });
  assert.equal((await captureCapabilities(SITE, { ask: yes, fetchImpl: web({ "https://shop.test/agent-manifest.json": MANIFEST }).fetchImpl, Client: down.Client })).reason, "bridge_unavailable");
  assert.ok(down.log.some((l) => l.dispose));
});

test("the catalog and manifest block are returned, and a differing well-known file is flagged", async () => {
  const same = web({ "https://shop.test/agent-manifest.json": MANIFEST, "https://shop.test/.well-known/w3gent.json": MANIFEST.w3gent });
  const c = fakeClient();
  const r = await captureCapabilities(SITE, { ask: yes, fetchImpl: same.fetchImpl, Client: c.Client });
  assert.equal(r.ok, true);
  assert.equal(r.bridgeUrl, "https://shop.test/bridge/action-bridge.html");
  assert.equal(r.providerName, "Fixture shop");
  assert.deepEqual(r.catalog, [{ name: "get_stock", description: "Live stock.", effect: "read", availability: "bridge", inputSchema: { type: "object" } }]);
  assert.deepEqual(r.manifestDeclaration, MANIFEST.w3gent);
  assert.equal(r.declarationMismatch, false);
  assert.equal(c.log.find((l) => l.connect !== undefined).connect, false, "reading the catalog never opens a window");
  const differs = web({ "https://shop.test/agent-manifest.json": MANIFEST, "https://shop.test/.well-known/w3gent.json": { ...MANIFEST.w3gent, capabilities: [{ action_name: "x" }] } });
  assert.equal((await captureCapabilities(SITE, { ask: yes, fetchImpl: differs.fetchImpl, Client: fakeClient().Client })).declarationMismatch, true);
  const noBlock = web({ "https://shop.test/agent-manifest.json": { ...MANIFEST, w3gent: undefined } });
  const nb = await captureCapabilities(SITE, { ask: yes, fetchImpl: noBlock.fetchImpl, Client: fakeClient().Client });
  assert.equal(nb.manifestDeclaration, null);
  assert.equal(nb.declarationMismatch, false);
});

test("declarationStatus reads the provider's file status from capability bases", () => {
  assert.equal(declarationStatus([{ basis: "declared" }, { basis: "not_declared" }]), "declared");
  assert.equal(declarationStatus([{ basis: "default" }]), "none");
  assert.equal(declarationStatus([{ basis: "declaration_invalid" }]), "invalid");
  assert.equal(declarationStatus([{ basis: "declaration_unavailable" }]), "unavailable");
  assert.equal(declarationStatus([{ basis: "other_network" }]), "other_network");
  assert.equal(declarationStatus([]), null);
});
