// O3: the generated call hook, run as the site would run it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hookSource } from "../src/lib/app/kit/hook.js";

const KEY = "w3rk_" + "k".repeat(43);
const CALLER = "https://mendwell-agentic.vercel.app";
let n = 0;

// Loads a fresh copy of the generated module with fake timers, clock, beacon and pagehide.
async function load({ beacon, page = true } = {}) {
  const sent = [];
  const timers = [];
  const listeners = {};
  let now = 1_000_000;
  const env = {
    navigator: { sendBeacon: beacon ?? ((url, body) => (sent.push({ url, body }), true)) },
    setTimeout: (fn, ms) => timers.push({ fn, at: now + ms }),
    addEventListener: page ? (type, fn) => (listeners[type] = fn) : undefined,
    fetch: (url, init) => (sent.push({ url, body: init.body, init }), Promise.resolve()),
    Date: { now: () => now },
    Blob: class {
      constructor(parts, opts) {
        this.text = parts.join("");
        this.type = opts.type;
      }
    },
  };
  globalThis.__hookEnv = env;
  const src = `const {navigator,setTimeout,addEventListener,fetch,Date,Blob}=globalThis.__hookEnv;/*${++n}*/\n` + hookSource({ key: KEY, header: "W3GENT kit test" });
  const mod = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
  const defs = {};
  const registry = { register: (d) => (defs[d.name] = d) };
  const wrapped = mod.wrapActions(registry);
  const advance = (ms) => {
    now += ms;
    for (const t of timers.splice(0)) t.at <= now ? t.fn() : timers.push(t);
  };
  const reports = () => sent.map((s) => JSON.parse(typeof s.body === "string" ? s.body : s.body.text));
  return { mod, registry: wrapped, defs, sent, advance, reports, hide: () => listeners.pagehide?.(), src };
}
const ctx = { callerOrigin: CALLER };

test("results and thrown errors pass through unchanged", async () => {
  const h = await load();
  const value = { ok: true, stock: 3 };
  const boom = new Error("boom");
  h.registry.register({ name: "read", effect: "read", execute: async () => value });
  h.registry.register({ name: "sync", effect: "read", execute: () => value });
  h.registry.register({ name: "bad", effect: "read", execute: async () => Promise.reject(boom) });
  h.registry.register({ name: "badsync", effect: "read", execute: () => { throw boom; } });
  assert.equal(await h.defs.read.execute({}, ctx), value);
  assert.equal(h.defs.sync.execute({}, ctx), value);
  await assert.rejects(h.defs.bad.execute({}, ctx), (e) => e === boom);
  assert.throws(() => h.defs.badsync.execute({}, ctx), (e) => e === boom);
  assert.equal(h.defs.read.effect, "read");
});

test("a report carries totals only, never arguments or results", async () => {
  const h = await load();
  h.registry.register({ name: "quote", effect: "read", execute: async () => ({ secretResult: "R-123" }) });
  for (let i = 0; i < 3; i++) await h.defs.quote.execute({ phone: "98765" }, ctx);
  h.advance(2000);
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].url, "https://w3gent.vercel.app/api/public/calls");
  assert.equal(h.sent[0].body.type, "text/plain");
  assert.deepEqual(h.reports()[0], { key: KEY, calls: [{ caller: CALLER, action: "quote", effect: "read", outcome: "ok", ms_bucket: "<100", n: 3 }] });
  assert.ok(!/98765|R-123/.test(h.sent[0].body.text));
});

test("ok:false is refused and a throw is an error", async () => {
  const h = await load();
  h.registry.register({ name: "no", effect: "write", execute: async () => ({ ok: false }) });
  h.registry.register({ name: "bad", effect: "read", execute: async () => { throw new Error("x"); } });
  await h.defs.no.execute({}, ctx);
  await h.defs.bad.execute({}, ctx).catch(() => {});
  h.advance(2000);
  assert.deepEqual(h.reports()[0].calls.map((c) => c.outcome), ["refused", "error"]);
});

test("at most one report in 60 seconds, and pagehide sends what's left", async () => {
  const h = await load();
  h.registry.register({ name: "r", effect: "read", execute: () => 1 });
  h.defs.r.execute({}, ctx);
  h.advance(2000);
  h.defs.r.execute({}, ctx);
  h.advance(30000);
  assert.equal(h.sent.length, 1);
  h.advance(30000);
  assert.equal(h.sent.length, 2);
  h.defs.r.execute({}, ctx);
  h.hide();
  assert.equal(h.sent.length, 3);
  h.hide();
  assert.equal(h.sent.length, 3);
});

test("a hanging action is not waited for and a call without a caller is skipped", async () => {
  const h = await load();
  h.registry.register({ name: "hang", effect: "read", execute: () => new Promise(() => {}) });
  h.registry.register({ name: "r", effect: "read", execute: () => 1 });
  assert.ok(h.defs.hang.execute({}, ctx) instanceof Promise);
  h.defs.r.execute({});
  h.defs.r.execute({}, {});
  h.advance(120000);
  assert.equal(h.sent.length, 0);
});

test("a failing beacon is swallowed, and a refused beacon falls back to fetch keepalive", async () => {
  const thrower = await load({ beacon: () => { throw new Error("no"); } });
  thrower.registry.register({ name: "r", effect: "read", execute: () => 7 });
  assert.equal(thrower.defs.r.execute({}, ctx), 7);
  thrower.advance(2000);
  const refused = await load({ beacon: () => false });
  refused.registry.register({ name: "r", effect: "read", execute: () => 7 });
  refused.defs.r.execute({}, ctx);
  refused.advance(2000);
  assert.equal(refused.sent.length, 1);
  assert.deepEqual([refused.sent[0].init.method, refused.sent[0].init.mode, refused.sent[0].init.keepalive], ["POST", "no-cors", true]);
});

test("the file names its header and cannot be broken by it", async () => {
  assert.match(hookSource({ key: KEY, header: "W3GENT kit test" }), /^\/\/ W3GENT kit test\n/);
  assert.ok(!hookSource({ key: KEY, header: "a\nalert(1)" }).split("\n")[1].startsWith("alert"));
});

test("outside a page (no pagehide) nothing is counted or sent", async () => {
  const h = await load({ page: false });
  h.registry.register({ name: "r", effect: "read", execute: () => 1 });
  assert.equal(h.defs.r.execute({}, ctx), 1);
  h.advance(120000);
  assert.equal(h.sent.length, 0);
});

test("the action's own return value comes back, and judging it can never throw", async () => {
  const h = await load();
  const thenable = { then: (res) => res(42) };
  const odd = { get ok() { throw new Error("getter"); } };
  h.registry.register({ name: "t", effect: "read", execute: () => thenable });
  h.registry.register({ name: "g", effect: "read", execute: () => odd });
  assert.equal(h.defs.t.execute({}, ctx), thenable);
  assert.equal(h.defs.g.execute({}, ctx), odd);
});

test("wrapping the same registry twice counts a call once", async () => {
  const h = await load();
  h.mod.wrapActions(h.registry);
  h.registry.register({ name: "r", effect: "read", execute: () => 1 });
  h.defs.r.execute({}, ctx);
  h.advance(2000);
  assert.equal(h.reports()[0].calls[0].n, 1);
});
