import { test } from "node:test";
import assert from "node:assert/strict";
import { runRead, runWrite, classifyWrite, flattenResult } from "../src/lib/agentic/embed-run.js";

// A fake ActionBridgeClient: records connects and requests; `catalog` and `execute` decide answers.
function fakeClient({ catalog = [], execute = async () => ({}), connectFails = false } = {}) {
  const log = [];
  class Client {
    constructor(url, brand) {
      this.url = url;
      log.push({ new: url, brand });
    }
    async connect(popup) {
      log.push({ connect: popup });
      if (connectFails) throw new Error("Action bridge unavailable.");
    }
    async request(type, payload) {
      log.push({ request: type, payload });
      if (type === "catalog") return catalog;
      return execute(payload);
    }
    dispose() {
      log.push({ dispose: true });
    }
  }
  return { Client, log };
}
const BRIDGE = "https://shop.test/bridge/action-bridge.html";
const stock = { name: "get_stock", effect: "read", description: "", inputSchema: {} };

test("a read checks the live catalog first", async () => {
  const { Client, log } = fakeClient({ catalog: [stock], execute: async () => ({ sku: "A", stock: 4 }) });
  const r = await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: { sku: "A" }, Client });
  assert.deepEqual(r, { ok: true, rows: [{ label: "sku", value: "A" }, { label: "stock", value: "4" }], value: { sku: "A", stock: 4 } });
  const requests = log.filter((l) => l.request).map((l) => l.request);
  assert.deepEqual(requests, ["catalog", "execute"]);
  const exec = log.find((l) => l.request === "execute").payload;
  assert.equal(exec.name, "get_stock");
  assert.deepEqual(exec.args, { sku: "A" });
  assert.match(exec.requestId, /^[0-9a-f-]{36}$/);
  assert.ok(log.filter((l) => l.connect !== undefined).every((l) => l.connect === false), "reads never open a window");
  assert.ok(log.some((l) => l.dispose));
});

test("a missing action is not_shared; a changed effect is effect_changed; no bridge is bridge_unavailable", async () => {
  const exec = [];
  const none = fakeClient({ catalog: [], execute: async (p) => exec.push(p) });
  assert.equal((await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client: none.Client })).reason, "not_shared");
  const changed = fakeClient({ catalog: [{ ...stock, effect: "irreversible" }], execute: async (p) => exec.push(p) });
  assert.equal((await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client: changed.Client })).reason, "effect_changed");
  assert.equal(exec.length, 0, "nothing runs after a failed catalog check");
  const down = fakeClient({ connectFails: true });
  assert.equal((await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client: down.Client })).reason, "bridge_unavailable");
  const failing = fakeClient({ catalog: [stock], execute: async () => { throw new Error("Invalid quantity"); } });
  const f = await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client: failing.Client });
  assert.equal(f.reason, "failed");
  assert.equal(f.detail, "Invalid quantity");
});

test("a write opens the provider's window, passes requested_from only when known, and never retries", async () => {
  let calls = 0;
  const { Client, log } = fakeClient({ execute: async () => (calls++, { ok: true, reference: "SHOP-0001", summary: "Reserved." }) });
  const r = await runWrite({ bridgeUrl: BRIDGE, actionName: "reserve_item", args: { sku: "A" }, requestedFrom: "https://host.test", Client });
  assert.deepEqual(r, { outcome: "confirmed", reference: "SHOP-0001", summary: "Reserved." });
  assert.equal(log.find((l) => l.connect !== undefined).connect, true, "a write connects in a popup");
  assert.deepEqual(log.find((l) => l.request === "execute").payload.args, { sku: "A", requested_from: "https://host.test" });
  const lost = fakeClient({ execute: async () => (calls++, Promise.reject(new Error("Action response timed out; outcome unknown. Check the site before retrying."))) });
  const before = calls;
  assert.equal((await runWrite({ bridgeUrl: BRIDGE, actionName: "reserve_item", args: { sku: "A" }, requestedFrom: null, Client: lost.Client })).outcome, "unknown");
  assert.equal(calls, before + 1, "exactly one attempt");
  assert.deepEqual(lost.log.find((l) => l.request === "execute").payload.args, { sku: "A" });
});

test("classifyWrite covers every outcome", () => {
  assert.equal(classifyWrite({ ok: true, reference: "R1" }).outcome, "confirmed");
  assert.equal(classifyWrite({ ok: true }).outcome, "failed", "a success without a reference isn't a confirmation");
  assert.equal(classifyWrite({ ok: false, outcome: "unknown", reason: "x" }).outcome, "unknown");
  assert.equal(classifyWrite(new Error("Action bridge closed; outcome unknown.")).outcome, "unknown");
  assert.equal(classifyWrite(new Error("Action response timed out; outcome unknown.")).outcome, "unknown");
  assert.equal(classifyWrite(new Error("User declined; action not started.")).outcome, "cancelled");
  assert.equal(classifyWrite({ ok: false, reason: "The visitor cancelled in VoltParts' window. Nothing was reserved." }).outcome, "cancelled");
  assert.equal(classifyWrite({ ok: false, reason: "Out of stock" }).outcome, "failed");
  assert.equal(classifyWrite(new Error("Action is not exposed to this caller.")).outcome, "failed");
  assert.equal(classifyWrite({ ok: true, reference: "has space" }).outcome, "failed", "references must be plain ids");
});

test("flattenResult caps rows and strings", () => {
  // Leaves at most three steps deep (array items count from 1); deeper values are left out.
  assert.deepEqual(flattenResult({ a: 1, b: { c: "x", d: { e: 1, f: { g: 2 } } }, f: [1, 2], g: null, h: true }), [
    { label: "a", value: "1" },
    { label: "b.c", value: "x" },
    { label: "b.d.e", value: "1" },
    { label: "f.1", value: "1" },
    { label: "f.2", value: "2" },
    { label: "g", value: "—" },
    { label: "h", value: "yes" },
  ]);
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ["k" + i, i]));
  assert.equal(flattenResult(many).length, 40);
  assert.equal(flattenResult({ s: "x".repeat(400) })[0].value.length, 300);
  assert.deepEqual(flattenResult("plain"), [{ label: "result", value: "plain" }]);
  assert.deepEqual(flattenResult({ parts: [{ sku: "A", stock: 2 }] }), [{ label: "parts.1.sku", value: "A" }, { label: "parts.1.stock", value: "2" }]);
});

test("final review: requested_from comes only from the observed host, never from typed or preset inputs", async () => {
  const { viewerFields } = await import("../src/lib/agentic/embed-run.js");
  assert.deepEqual(viewerFields([{ name: "sku" }, { name: "requested_from" }]).map((f) => f.name), ["sku"]);
  const typed = fakeClient({ execute: async () => ({ ok: true, reference: "R1" }) });
  await runWrite({ bridgeUrl: BRIDGE, actionName: "reserve_item", args: { sku: "A", requested_from: "https://evil.test" }, requestedFrom: null, Client: typed.Client });
  assert.deepEqual(typed.log.find((l) => l.request === "execute").payload.args, { sku: "A" });
  const known = fakeClient({ execute: async () => ({ ok: true, reference: "R1" }) });
  await runWrite({ bridgeUrl: BRIDGE, actionName: "reserve_item", args: { sku: "A", requested_from: "https://evil.test" }, requestedFrom: "https://host.test", Client: known.Client });
  assert.deepEqual(known.log.find((l) => l.request === "execute").payload.args, { sku: "A", requested_from: "https://host.test" });
});

// O2 Task 9: the provider's receipt check link passes through; the embed says where a call ran.
test("classifyWrite keeps verifyUrl and caps its length", async () => {
  const { eventBody } = await import("../src/lib/agentic/embed-run.js");
  const url = "https://voltparts-agentic.vercel.app/api/receipts/check?reference=VP-1&check=abc";
  assert.equal(classifyWrite({ ok: true, reference: "VP-1", verifyUrl: url }).verifyUrl, url);
  assert.equal(classifyWrite({ ok: true, reference: "VP-1", verifyUrl: "x".repeat(501) }).verifyUrl, undefined);
  assert.equal(classifyWrite({ ok: true, reference: "VP-1", verifyUrl: 5 }).verifyUrl, undefined);
  assert.equal(classifyWrite({ ok: false, reason: "no", verifyUrl: url }).verifyUrl, undefined);
  assert.deepEqual(eventBody("read_ran", false), { kind: "read_ran", via: "link" });
  assert.deepEqual(eventBody("confirmed", true), { kind: "confirmed", via: "embed" });
});

// Owner's test 9, 22 Dec: the preview restarted per keystroke and every stale connection kept loading,
// until the last one timed out and both parts said "couldn't be reached".
test("a read whose bridge doesn't answer tries once more with a fresh connection", async () => {
  let n = 0;
  const log = [];
  class Client {
    constructor() { this.n = ++n; }
    async connect() { log.push({ connect: this.n }); if (this.n === 1) throw new Error("Action bridge unavailable."); }
    async request(type) { return type === "catalog" ? [stock] : { sku: "A", stock: 4 }; }
    dispose() { log.push({ dispose: this.n }); }
  }
  const r = await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: { sku: "A" }, Client, retryMs: 0 });
  assert.equal(r.ok, true);
  assert.deepEqual(log, [{ connect: 1 }, { dispose: 1 }, { connect: 2 }, { dispose: 2 }]);
});

test("a read that is no longer wanted stops, closes its connection and runs nothing", async () => {
  const ac = new AbortController();
  const ran = [];
  const log = [];
  class Client {
    async connect(_popup, signal) { log.push({ signal: signal === ac.signal }); ac.abort(); throw new Error("aborted"); }
    async request(type) { ran.push(type); return []; }
    dispose() { log.push({ dispose: true }); }
  }
  const r = await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client, signal: ac.signal, retryMs: 0 });
  assert.deepEqual(r, { ok: false, reason: "cancelled" });
  assert.deepEqual(ran, []);
  assert.deepEqual(log, [{ signal: true }, { dispose: true }], "no second try once cancelled");
  // Already cancelled: no connection at all.
  const before = log.length;
  assert.equal((await runRead({ bridgeUrl: BRIDGE, actionName: "get_stock", effect: "read", args: {}, Client, signal: ac.signal })).reason, "cancelled");
  assert.equal(log.length, before);
});
