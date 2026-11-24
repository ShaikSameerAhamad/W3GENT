import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerActions } from "../public/site-actions.js";

function collect() {
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  return actions;
}

let calls;
const saved = globalThis.fetch;
function stubFetch(status, body) {
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}
beforeEach(() => { calls = []; });
afterEach(() => { globalThis.fetch = saved; });

test("registers exactly the two read actions", () => {
  const actions = collect();
  assert.deepEqual([...actions.keys()].sort(), ["get_workspace_state", "list_activity"]);
  for (const a of actions.values()) {
    assert.equal(a.effect, "read");
    assert.equal(a.inputSchema.type, "object");
    assert.equal(a.inputSchema.additionalProperties, false);
  }
});

test("state action returns backend JSON", async () => {
  const state = { ok: true, workspace: { id: "ws_0123456789abcdef", createdAt: "2026-11-23T00:00:00.000Z" }, counts: { activity: 1 } };
  stubFetch(200, state);
  const out = await collect().get("get_workspace_state").execute({});
  assert.deepEqual(out, state);
  assert.equal(calls[0].url, "/api/workspace/state");
  assert.equal(calls[0].init.cache, "no-store");
  assert.equal(calls[0].init.credentials, "same-origin");
});

test("backend failure becomes ok:false with reason", async () => {
  stubFetch(503, { ok: false, reason: "backend_unavailable" });
  const out = await collect().get("get_workspace_state").execute({});
  assert.deepEqual(out, { ok: false, reason: "backend_unavailable" });
});

test("limit is passed through", async () => {
  stubFetch(200, { ok: true, items: [] });
  await collect().get("list_activity").execute({ limit: 5 });
  assert.ok(calls[0].url.endsWith("?limit=5"));
});

test("every agentTools action is registered", () => {
  const manifest = JSON.parse(readFileSync(new URL("../agent/agent-manifest.template.json", import.meta.url), "utf8"));
  const names = [...collect().keys()];
  for (const tool of manifest.actions.agentTools) assert.ok(names.includes(tool), tool + " is not registered");
});
