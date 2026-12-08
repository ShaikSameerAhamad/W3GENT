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

const READS = ["get_workspace_state", "list_activity", "list_sites", "inspect_site", "list_connections", "prepare_connection", "get_partner_links", "search_index", "list_capabilities", "prepare_share", "list_watches", "prepare_watch", "find_watchable"];
const WRITES = ["save_connection", "publish_share", "revoke_share", "activate_watch", "pause_watch", "watch_provider"];

test("registers the site and connection actions with the right effects", () => {
  const actions = collect();
  assert.deepEqual([...actions.keys()].sort(), [...READS, ...WRITES].sort());
  for (const name of READS) assert.equal(actions.get(name).effect, "read", name);
  for (const name of WRITES) assert.equal(actions.get(name).effect, "irreversible", name);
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

test("every agentTools action is registered by the page or the bridge", async () => {
  const manifest = JSON.parse(readFileSync(new URL("../agent/agent-manifest.template.json", import.meta.url), "utf8"));
  // The bridge's actions run only for other sites (Plan 7): their names are in agentTools too.
  const { writeFileSync } = await import("node:fs");
  const { renderCallers, DEFAULT_WATCH_CALLERS } = await import("../agent/callers.mjs");
  writeFileSync(new URL("../public/bridge/callers.js", import.meta.url), // The production list, as bridge-actions.test.mjs writes it: test files run in parallel.
    renderCallers(DEFAULT_WATCH_CALLERS, { origin: "https://w3gent.vercel.app" }));
  const bridge = new Map();
  (await import("../public/bridge/bridge-actions.js")).registerActions({ register: (a) => bridge.set(a.name, a) });
  const names = [...collect().keys(), ...bridge.keys()];
  for (const tool of manifest.actions.agentTools) assert.ok(names.includes(tool), tool + " is not registered");
  assert.ok(manifest.actions.agentTools.includes("list_public_watchable") && manifest.actions.agentTools.includes("start_watch"));
  assert.equal(names.includes("not_an_action"), false);
});

// Plan 4 Task 7: W3GENT's agent searches the open index in the visitor's own order.
const entry = (i, over = {}) => ({ name: `Site ${i}`, url: `https://s${i}.example`, networkUrls: [`https://s${i}.example/n`], description: `About repairs ${i}`, sources: ["directory"], ownerVerified: false, verifiedAt: null, filesCheckedAt: null, filesCheck: null, nanda: { listed: false, domainVerified: false }, ...over });

test("search_index returns at most 20 entries with only public fields", async () => {
  routes({ "GET /api/index": { version: 1, license: "CC0-1.0", entries: Array.from({ length: 30 }, (_, i) => entry(i, i === 3 ? { sources: ["listed"], ownerVerified: true, description: "Bikes" } : {})) } });
  const search = collect().get("search_index");
  const all = await search.execute({});
  assert.equal(all.ok, true);
  assert.equal(all.entries.length, 20);
  for (const e of all.entries) assert.deepEqual(Object.keys(e).sort(), ["description", "name", "networkUrl", "ownerVerified", "sources", "url"]);
  const bikes = await search.execute({ text: "bikes" });
  assert.deepEqual(bikes.entries.map((e) => e.name), ["Site 3"]);
  assert.equal((await search.execute({ source: "listed" })).entries.length, 1);
  assert.equal((await search.execute({ limit: 5 })).entries.length, 5);
  assert.ok(search.description.includes("no ranking"));
});

test("list_sites and inspect_site return summaries without snapshots or steps", async () => {
  const full = { ...A, status: "tested", snapshot: { name: "parts_supply", agents: [{ name: "front" }, { name: "helper" }], peers: ["https://p.example/n"], actions: ["get_stock"], edges: [{ x: 1 }] } };
  routes({
    "GET /api/sites": { ok: true, sites: [full] },
    ["GET /api/sites/" + A.id]: { ok: true, site: full, tests: [{ outcome: "passed", reason: null, steps: [{ kind: "agent" }] }], connections: [] },
  });
  const actions = collect();
  const list = await actions.get("list_sites").execute({});
  assert.deepEqual(list, { ok: true, sites: [{ id: A.id, networkName: "parts_supply", networkUrl: A.networkUrl, origin: A.origin, status: "tested" }] });
  const one = await actions.get("inspect_site").execute({ siteId: A.id });
  assert.deepEqual(one, {
    ok: true,
    site: { id: A.id, networkName: "parts_supply", networkUrl: A.networkUrl, origin: A.origin, status: "tested", agents: ["front", "helper"], peers: ["https://p.example/n"], actions: ["get_stock"] },
    lastTest: { outcome: "passed", reason: null },
    connections: [],
  });
  assert.ok(!JSON.stringify(one).includes("steps"));
});

// Plan 5 Task 7: the capability specialist lists capabilities and drafts, publishes and revokes shares.
const CAP = { id: "cap_aaaaaaaaaaaa", siteId: A.id, actionName: "get_part_availability", description: "Live stock.", effect: "read", reuse: "read", embedOrigins: "*", basis: "declared", siteVerified: false, providerName: "VoltParts", inputSchema: { type: "object", properties: { sku: { type: "string" } } }, bridgeUrl: "https://voltparts-agentic.vercel.app/bridge/action-bridge.html", watch: null, readAt: "x", shares: 0, availability: "bridge" };
const WCAP = { ...CAP, id: "cap_bbbbbbbbbbbb", actionName: "reserve_part", effect: "irreversible", reuse: "write", embedOrigins: ["https://host.test"] };
const NOCAP = { ...CAP, id: "cap_cccccccccccc", actionName: "get_parts_catalog", reuse: "none", embedOrigins: [], basis: "not_declared" };
const TOKEN = "T".repeat(43);

test("list_capabilities returns summaries without schemas", async () => {
  routes({ "GET /api/capabilities": { ok: true, capabilities: [CAP, WCAP] }, "GET /api/sites": { ok: true, sites: [A] } });
  const r = await collect().get("list_capabilities").execute({});
  assert.equal(r.ok, true);
  assert.deepEqual(r.capabilities[0], { id: CAP.id, site: "parts_supply", actionName: "get_part_availability", effect: "read", reuse: "read", basis: "declared", embedOrigins: "*", siteVerified: false });
  assert.ok(!JSON.stringify(r).includes("inputSchema"));
  assert.ok(!JSON.stringify(r).includes("bridge"));
});

test("prepare_share changes nothing and reports the Worker's refusal", async () => {
  routes({ "GET /api/capabilities": { ok: true, capabilities: [CAP, WCAP, NOCAP] } });
  const prepare = collect().get("prepare_share");
  const ok = await prepare.execute({ capabilityId: CAP.id, embedOrigins: ["*"] });
  assert.equal(ok.ok, true);
  assert.equal(ok.draft.allowed, true);
  assert.equal(ok.draft.hosts, "*");
  assert.equal(ok.draft.capability.actionName, "get_part_availability");
  assert.match(ok.draft.embedCodePreview, /data-w3gent-embed/);
  assert.equal((await prepare.execute({ capabilityId: WCAP.id, embedOrigins: ["*"] })).draft.reason, "origin_not_allowed");
  assert.equal((await prepare.execute({ capabilityId: WCAP.id, embedOrigins: ["https://other.test"] })).draft.reason, "origin_not_allowed");
  assert.equal((await prepare.execute({ capabilityId: WCAP.id, embedOrigins: [] })).draft.reason, "origin_not_allowed");
  assert.equal((await prepare.execute({ capabilityId: WCAP.id, embedOrigins: ["https://host.test"] })).draft.allowed, true);
  const no = await prepare.execute({ capabilityId: NOCAP.id, embedOrigins: ["*"] });
  assert.equal(no.draft.allowed, false);
  assert.equal(no.draft.reason, "reuse_not_allowed");
  assert.equal((await prepare.execute({ capabilityId: "cap_000000000000", embedOrigins: ["*"] })).reason, "capability_not_found");
  assert.ok(calls.every((c) => (c.init.method || "GET") === "GET"), "a draft only reads");
});

test("publish_share and revoke_share are irreversible and call their routes", async () => {
  routes({
    ["POST /api/capabilities/" + CAP.id + "/shares"]: { ok: true, share: { id: "shr_aaaaaaaaaaaa", token: TOKEN, status: "active", counts: {} } },
    "POST /api/shares/shr_aaaaaaaaaaaa/revoke": { ok: true, share: { id: "shr_aaaaaaaaaaaa", token: TOKEN, status: "revoked" } },
  });
  const actions = collect();
  const pub = await actions.get("publish_share").execute({ capabilityId: CAP.id, embedOrigins: ["*"] });
  assert.deepEqual(pub, { ok: true, share: { id: "shr_aaaaaaaaaaaa", link: "https://w3gent.vercel.app/embed/" + TOKEN, status: "active" } });
  const sent = JSON.parse(calls[0].init.body);
  assert.deepEqual(sent, { embedOrigins: "*", args: {} });
  const rev = await actions.get("revoke_share").execute({ shareId: "shr_aaaaaaaaaaaa" });
  assert.deepEqual(rev, { ok: true, share: { id: "shr_aaaaaaaaaaaa", status: "revoked" } });
  assert.ok(!JSON.stringify(rev).includes(TOKEN), "revoke never returns the token");
  const pubHosts = await actions.get("publish_share").execute({ capabilityId: CAP.id, embedOrigins: ["https://a.test"] });
  assert.equal(pubHosts.ok, true);
  assert.deepEqual(JSON.parse(calls[2].init.body).embedOrigins, ["https://a.test"]);
});

test("bad ids are refused before any request", async () => {
  routes({});
  const actions = collect();
  assert.equal((await actions.get("prepare_share").execute({ capabilityId: "nope", embedOrigins: ["*"] })).reason, "invalid_capability_id");
  assert.equal((await actions.get("publish_share").execute({ capabilityId: "cap_123", embedOrigins: ["*"] })).reason, "invalid_capability_id");
  assert.equal((await actions.get("revoke_share").execute({ shareId: "shr_x" })).reason, "invalid_share_id");
  assert.equal(calls.length, 0);
});

// Plan 6 Task 8: the watch specialist lists, drafts, activates and pauses watches.
const WATCH = { id: "wat_aaaaaaaaaaaa", siteId: A.id, provider: { name: "VoltParts", origin: A.origin }, status: "active", lastValue: 0, lastCheckedAt: "2026-11-25T10:00:00Z", stale: false, describe: { title: "VoltParts: BAT-PXL7A-01 stock > 0", condition: "stock > 0" }, feedUrl: "https://voltparts-agentic.vercel.app/api/public/availability.json", followupAction: "reserve_part" };
const DRAFT_BODY = { capabilityId: "cap_aaaaaaaaaaaa", itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 60 };

test("list_watches returns summaries", async () => {
  routes({ "GET /api/watches": { ok: true, unread: 1, watches: [WATCH] }, ["GET /api/watches/" + WATCH.id]: { ok: true, watch: WATCH, events: [{ id: "wev_1" }, { id: "wev_2" }] } });
  const r = await collect().get("list_watches").execute({});
  assert.deepEqual(r, { ok: true, unread: 1, watches: [{ id: WATCH.id, describe: WATCH.describe.title, provider: "VoltParts", status: "active", lastValue: 0, lastCheckedAt: WATCH.lastCheckedAt, stale: false, followupAction: "reserve_part" }] });
  assert.ok(!JSON.stringify(r).includes("availability.json"), "no feed URLs");
});

test("prepare_watch only reads", async () => {
  routes({ "POST /api/watches/draft": { ok: true, draft: { describe: { title: "T", condition: "stock > 0" }, trueNow: false, current: { value: 0 } } } });
  const r = await collect().get("prepare_watch").execute(DRAFT_BODY);
  assert.equal(r.ok, true);
  assert.equal(r.draft.trueNow, false);
  assert.deepEqual(JSON.parse(calls[0].init.body), DRAFT_BODY);
  assert.ok(calls.every((c) => c.url !== "/api/watches"), "a draft never activates");
});

test("activate_watch and pause_watch are irreversible and call their routes", async () => {
  routes({ "POST /api/watches": { ok: true, watch: WATCH }, ["POST /api/watches/" + WATCH.id + "/pause"]: { ok: true, watch: { ...WATCH, status: "paused" } } });
  const actions = collect();
  assert.equal(actions.get("activate_watch").effect, "irreversible");
  assert.equal(actions.get("pause_watch").effect, "irreversible");
  assert.deepEqual(await actions.get("activate_watch").execute(DRAFT_BODY), { ok: true, watch: { id: WATCH.id, status: "active", describe: WATCH.describe.title } });
  assert.deepEqual(await actions.get("pause_watch").execute({ watchId: WATCH.id }), { ok: true, watch: { id: WATCH.id, status: "paused" } });
});

test("bad watch ids are refused before any request", async () => {
  routes({});
  const actions = collect();
  assert.equal((await actions.get("pause_watch").execute({ watchId: "wat_x" })).reason, "invalid_watch_id");
  assert.equal((await actions.get("prepare_watch").execute({ ...DRAFT_BODY, capabilityId: "nope" })).reason, "invalid_capability_id");
  assert.equal((await actions.get("activate_watch").execute({ ...DRAFT_BODY, capabilityId: "nope" })).reason, "invalid_capability_id");
  assert.equal(calls.length, 0);
});

test("a wait for two units can be started without importing the shop, at the pace it allows", async () => {
  const sent = [];
  let stock = 0;
  globalThis.fetch = async (url, init = {}) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    const slow = body.cadence < 300;
    const answer = slow ? { ok: false, reason: "cadence_too_short" } : String(url).endsWith("/draft") ? { ok: true, draft: { current: { value: stock } } } : { ok: true, watch: { id: "wat_000000000001", status: "active", describe: { title: "stock >= 2" } } };
    return new Response(JSON.stringify(answer), { status: slow ? 400 : 200 });
  };
  const out = await collect().get("watch_provider").execute({ provider: A.origin, item: "BAT-PXL7A-01", field: "stock", op: "gte", value: 2 });
  assert.equal(out.ok, true);
  assert.deepEqual(sent.map((s) => s.cadence), [60, 300, 300]);
  assert.deepEqual([sent[2].op, sent[2].value, sent[2].item], ["gte", 2, "BAT-PXL7A-01"]);
  // Already available: say so, start nothing.
  stock = 5;
  sent.length = 0;
  const now = await collect().get("watch_provider").execute({ provider: A.origin, item: "BAT-PXL7A-01", field: "stock", op: "gte", value: 2 });
  assert.deepEqual([now.started, now.alreadyTrue, now.currentValue], [false, true, 5]);
  assert.equal(sent.length, 2);
});

test("a partner shop can be named; its address comes from the network's own labels", async () => {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    const body = String(url) === "/w3gent.network.json" ? { link_labels: { [A.origin + "/parts_supply"]: "VoltParts" } } : { ok: true, feeds: [] };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  await collect().get("find_watchable").execute({ provider: "voltparts" });
  assert.equal(asked[1], "/api/public/watchable?items=1&origin=" + encodeURIComponent(A.origin));
});

test("get_partner_links gives VoltParts, Mendwell and each site chosen for the chat", async () => {
  const data = new Map([["w3gent.chatSites", JSON.stringify([{ name: "book_barn", url: "https://books.example/front" }, { name: "bad", url: "javascript:x" }])]]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) } });
  try {
    const out = await collect().get("get_partner_links").execute({});
    assert.deepEqual(out.partners, [
      { name: "VoltParts", network: "https://voltparts-agentic.vercel.app/parts_supply", link: "https://voltparts-agentic.vercel.app/" },
      { name: "Mendwell", network: "https://mendwell-agentic.vercel.app/repair_service", link: "https://mendwell-agentic.vercel.app/" },
      { name: "book_barn", network: "https://books.example/front", link: "https://books.example/" },
    ]);
  } finally {
    delete globalThis.localStorage;
  }
});
