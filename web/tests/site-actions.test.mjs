import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { copyBrowserModules } from "../agent/build-agent.mjs";
import { fileURLToPath } from "node:url";

// site-actions.js imports ./w3gent/export.js, which the build copies into public/.
copyBrowserModules(fileURLToPath(new URL("..", import.meta.url)));
const { registerActions } = await import("../public/site-actions.js");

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

const READS = ["get_workspace_state", "list_activity", "list_sites", "inspect_site", "list_connections", "prepare_connection", "get_partner_links"];

test("registers the site and connection actions with the right effects", () => {
  const actions = collect();
  assert.deepEqual([...actions.keys()].sort(), [...READS, "save_connection"].sort());
  for (const name of READS) assert.equal(actions.get(name).effect, "read", name);
  assert.equal(actions.get("save_connection").effect, "irreversible");
  for (const a of actions.values()) {
    assert.equal(a.inputSchema.type, "object");
    assert.equal(a.inputSchema.additionalProperties, false);
  }
});

function routes(map) {
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const body = map[(init.method || "GET") + " " + String(url)];
    return new Response(JSON.stringify(body ?? { ok: false, reason: "not_found" }), { status: body ? 200 : 404, headers: { "content-type": "application/json" } });
  };
}
const site = (id, networkName, origin) => ({ id, networkName, origin, networkUrl: origin + "/" + networkName, snapshot: { name: networkName } });
const A = site("site_aaaaaaaaaaaa", "parts_supply", "https://voltparts-agentic.vercel.app");
const B = site("site_bbbbbbbbbbbb", "repair_service", "https://mendwell-agentic.vercel.app");

test("prepare_connection writes nothing and returns the export", async () => {
  routes({ ["GET /api/sites/" + A.id]: { ok: true, site: A }, ["GET /api/sites/" + B.id]: { ok: true, site: B } });
  const out = await collect().get("prepare_connection").execute({ fromSiteId: A.id, toSiteId: B.id });
  assert.equal(out.ok, true);
  assert.deepEqual(out.draft.export.allowedPeers, ["https://mendwell-agentic.vercel.app"]);
  assert.equal(out.draft.export.toolRef, "https://mendwell-agentic.vercel.app/repair_service");
  for (const c of calls) assert.equal(c.init.method || "GET", "GET");
});

test("prepare_connection reports a missing site", async () => {
  routes({ ["GET /api/sites/" + A.id]: { ok: true, site: A } });
  const out = await collect().get("prepare_connection").execute({ fromSiteId: A.id, toSiteId: B.id });
  assert.deepEqual(out, { ok: false, reason: "not_found" });
});

test("save_connection posts the pair", async () => {
  routes({ "POST /api/connections": { ok: true, connection: { id: "conn_cccccccccccc", fromSiteId: A.id, toSiteId: B.id } } });
  const out = await collect().get("save_connection").execute({ fromSiteId: A.id, toSiteId: B.id });
  assert.equal(out.ok, true);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), { fromSiteId: A.id, toSiteId: B.id });
});

test("inspect_site and list reads call their routes", async () => {
  routes({ ["GET /api/sites/" + A.id]: { ok: true, site: A, tests: [], connections: [] }, "GET /api/sites": { ok: true, sites: [A] }, "GET /api/connections": { ok: true, connections: [] } });
  const actions = collect();
  assert.equal((await actions.get("inspect_site").execute({ siteId: A.id })).site.id, A.id);
  assert.equal((await actions.get("list_sites").execute({})).sites.length, 1);
  assert.deepEqual((await actions.get("list_connections").execute({})).connections, []);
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
