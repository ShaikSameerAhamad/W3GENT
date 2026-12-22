// Plan 7 Task 2: what W3GENT's own bridge shares with other agentic sites.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { renderCallers, DEFAULT_WATCH_CALLERS } from "../agent/callers.mjs";
import { copyBrowserModules } from "../agent/build-agent.mjs";

const web = fileURLToPath(new URL("..", import.meta.url));
const MENDWELL = "https://mendwell-agentic.vercel.app";
// The build writes callers.js; the tests write the production list.
mkdirSync(web + "public/bridge", { recursive: true });
// The production list, as site-actions.test.mjs writes it: test files run in parallel.
writeFileSync(web + "public/bridge/callers.js", renderCallers(DEFAULT_WATCH_CALLERS, { origin: "https://w3gent.vercel.app" }));
copyBrowserModules(web);
const { registerActions } = await import("../public/bridge/bridge-actions.js");

function collect() {
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  return actions;
}
let calls;
const saved = globalThis.fetch;
beforeEach(() => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ ok: true, provider: { name: "VoltParts", origin: "https://voltparts-agentic.vercel.app" }, feeds: [] }), { status: 200, headers: { "content-type": "application/json" } });
  };
});
afterEach(() => {
  globalThis.fetch = saved;
});

test("the bridge shares list_public_watchable with every site and start_watch only with the listed callers", () => {
  const a = collect();
  const list = a.get("list_public_watchable");
  assert.equal(list.effect, "read");
  assert.equal(list.availability, "bridge");
  assert.deepEqual(list.callerOrigins, ["*"]);
  const start = a.get("start_watch");
  assert.equal(start.effect, "write");
  assert.equal(start.availability, "bridge");
  assert.equal(start.confirmsInWindow, true);
  assert.deepEqual(start.callerOrigins, [MENDWELL, "https://voltparts-agentic.vercel.app"]);
  assert.equal(start.callerOrigins.includes("*"), false);
  assert.match(start.description, /never send names, emails or chat text/);
  assert.equal(start.inputSchema.additionalProperties, false);
  assert.deepEqual(start.inputSchema.required.sort(), ["field", "item", "op", "provider", "value"]);
});

test("start_watch refuses a caller that isn't listed, before any request", async () => {
  const r = await collect().get("start_watch").execute({ provider: "https://voltparts-agentic.vercel.app", item: "BAT-1", field: "stock", op: "gt", value: 0 }, { callerOrigin: "https://evil.example" });
  assert.equal(r.ok, false);
  assert.match(r.reason, /isn't allowed to start/);
  assert.equal(calls.length, 0);
});

test("start_watch refuses unknown keys and bad values before any window", async () => {
  const start = collect().get("start_watch");
  const base = { provider: "https://voltparts-agentic.vercel.app", item: "BAT-1", field: "stock", op: "gt", value: 0 };
  for (const bad of [{ ...base, email: "a@b.c" }, { ...base, provider: "voltparts" }, { ...base, op: "contains" }, { ...base, value: "1" }, { ...base, cadence: 120 }, { ...base, item: "" }]) {
    const r = await start.execute(bad, { callerOrigin: MENDWELL });
    assert.equal(r.ok, false, JSON.stringify(bad));
  }
  assert.equal(calls.length, 0);
});

test("list_public_watchable sends only the provider origin", async () => {
  const r = await collect().get("list_public_watchable").execute({ provider: "https://voltparts-agentic.vercel.app" }, { callerOrigin: MENDWELL });
  assert.equal(r.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/public/watchable?origin=https%3A%2F%2Fvoltparts-agentic.vercel.app");
  assert.equal(calls[0].init?.credentials, "omit");
  const bad = await collect().get("list_public_watchable").execute({ provider: "not an origin" }, {});
  assert.equal(bad.ok, false);
  assert.equal(calls.length, 1);
});

test("callers must be exact origins, never \"*\", loopback only for a loopback W3GENT", () => {
  assert.match(renderCallers([MENDWELL], { origin: "https://w3gent.vercel.app" }), /PARTNER_WATCH_ORIGINS = \["https:\/\/mendwell-agentic\.vercel\.app"\]/);
  assert.throws(() => renderCallers(["*"], { origin: "https://w3gent.vercel.app" }));
  assert.throws(() => renderCallers([MENDWELL + "/x"], { origin: "https://w3gent.vercel.app" }));
  assert.throws(() => renderCallers(["http://127.0.0.1:8806"], { origin: "https://w3gent.vercel.app" }));
  assert.match(renderCallers(["http://127.0.0.1:8806"], { origin: "http://localhost:3100" }), /127\.0\.0\.1:8806/);
  assert.throws(() => renderCallers([], { origin: "https://w3gent.vercel.app" }));
});

test("start_watch leaves the cadence to the provider's fastest when the caller names none", async () => {
  const { startArgs } = await import("../public/bridge/bridge-actions.js");
  const base = { provider: "https://voltparts-agentic.vercel.app", item: "BAT-1", field: "stock", op: "gt", value: 0 };
  assert.equal(startArgs(base).cadence, undefined, "W3GENT's server picks as often as VoltParts allows");
  assert.equal(startArgs({ ...base, cadence: 900 }).cadence, 900, "a caller's own choice stays");
});

test("W3GENT's own widgets may start a watch, naming the page they're on", async () => {
  const { startArgs } = await import("../public/bridge/bridge-actions.js");
  const savedLocation = globalThis.location;
  globalThis.location = { origin: "https://w3gent.vercel.app" };
  try {
    const start = collect().get("start_watch");
    assert.ok(start.callerOrigins.includes("https://w3gent.vercel.app"));
    assert.ok(start.inputSchema.properties.via);
    const base = { provider: "https://voltparts-agentic.vercel.app", item: "BAT-1", field: "stock", op: "gt", value: 0 };
    assert.equal(startArgs({ ...base, via: "https://blog.example" }, { self: true }).via, "https://blog.example");
    assert.equal(startArgs({ ...base, via: "https://blog.example" }, { self: false }), null, "only W3GENT's own pages may say where they are");
    assert.equal(startArgs({ ...base, via: "not an origin" }, { self: true }), null);
    const r = await start.execute({ ...base, via: "https://blog.example" }, { callerOrigin: MENDWELL });
    assert.equal(r.code, "invalid_watch");
  } finally {
    globalThis.location = savedLocation;
  }
});
