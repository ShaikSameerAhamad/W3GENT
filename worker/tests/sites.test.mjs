import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const VOLT = "https://voltparts-agentic.vercel.app/parts_supply";
const MEND = "https://mendwell-agentic.vercel.app/repair_service";
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [], edges: [] };
const body = (over = {}) => ({ networkUrl: VOLT, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot, ...over });

async function ready(e, secret = S1) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
}
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });

test("import creates a declared site record", async () => {
  const e = env();
  await ready(e);
  const r = await call(e, "POST", "/sites", { body: body() });
  assert.equal(r.status, 200);
  const s = r.json.site;
  assert.match(s.id, /^site_[0-9a-f]{12}$/);
  assert.equal(s.status, "declared");
  assert.equal(s.origin, "https://voltparts-agentic.vercel.app");
  assert.equal(s.networkName, "parts_supply");
  assert.deepEqual(s.snapshot, snapshot);
});

test("importing the same site again updates it and keeps its tests", async () => {
  const e = env();
  await ready(e);
  const first = (await call(e, "POST", "/sites", { body: body() })).json.site;
  await call(e, "POST", `/sites/${first.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  const again = (await call(e, "POST", "/sites", { body: body({ networkHash: "c".repeat(64) }) })).json.site;
  assert.equal(again.id, first.id);
  assert.equal(again.networkHash, "c".repeat(64));
  const list = (await call(e, "GET", "/sites")).json.sites;
  assert.equal(list.length, 1);
  const detail = (await call(e, "GET", `/sites/${first.id}`)).json;
  assert.equal(detail.tests.length, 1);
});

test("invalid bodies are refused", async () => {
  const e = env();
  await ready(e);
  for (const bad of [body({ networkUrl: "ftp://x/y" }), body({ snapshot: undefined }), body({ source: "other" }), body({ networkUrl: "https://example.com/" })]) {
    const r = await call(e, "POST", "/sites", { body: bad });
    assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 80));
    assert.equal(r.json.reason, "invalid_site");
  }
});

test("snapshots over 64 KB are refused", async () => {
  const e = env();
  await ready(e);
  const r = await call(e, "POST", "/sites", { body: body({ snapshot: { blob: "x".repeat(70000) } }) });
  assert.equal(r.status, 413);
  assert.equal(r.json.reason, "snapshot_too_large");
});

test("a passing test marks the site tested, a failing one failed", async () => {
  const e = env();
  await ready(e);
  const site = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const t = { steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" };
  const pass = await call(e, "POST", `/sites/${site.id}/tests`, { body: { ...t, outcome: "passed" } });
  assert.match(pass.json.test.id, /^test_[0-9a-f]{12}$/);
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.site.status, "tested");
  await call(e, "POST", `/sites/${site.id}/tests`, { body: { ...t, outcome: "failed", reason: "blocked_by_cors" } });
  const after = (await call(e, "GET", `/sites/${site.id}`)).json;
  assert.equal(after.site.status, "failed");
  assert.equal(after.tests[0].reason, "blocked_by_cors");
});

test("steps are sanitized", async () => {
  const e = env();
  await ready(e);
  const site = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const step = { kind: "remote_call", phase: "fail", requestPayload: { secret: 1 }, error: "x".repeat(400), apiKey: "k", prompt: "p", network: "parts_supply" };
  await call(e, "POST", `/sites/${site.id}/tests`, { body: { outcome: "failed", reason: "unknown", steps: [step], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  const stored = (await call(e, "GET", `/sites/${site.id}`)).json.tests[0].steps[0];
  const allowed = ["kind", "phase", "origin", "peerOrigin", "network", "agent", "tool", "ms", "ok", "error", "note"];
  for (const k of Object.keys(stored)) assert.ok(allowed.includes(k), "unexpected key " + k);
  assert.equal(stored.error.length, 300);
  assert.equal(stored.network, "parts_supply");
});

test("connections need two different sites of this workspace", async () => {
  const e = env();
  await ready(e);
  await ready(e, S2);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const b = (await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) })).json.site;
  const other = (await call(e, "POST", "/sites", { body: body(), secret: S2 })).json.site;
  assert.equal((await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: a.id } })).status, 400);
  const foreign = await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: other.id } });
  assert.equal(foreign.status, 400);
  assert.equal(foreign.json.reason, "invalid_connection");
  const one = (await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: b.id } })).json.connection;
  const two = (await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: b.id } })).json.connection;
  assert.match(one.id, /^conn_[0-9a-f]{12}$/);
  assert.equal(two.id, one.id);
  assert.equal((await call(e, "GET", "/connections")).json.connections.length, 1);
});

test("removing a site removes its tests and connections", async () => {
  const e = env();
  await ready(e);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const b = (await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) })).json.site;
  await call(e, "POST", `/sites/${a.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: b.id } });
  assert.equal((await call(e, "DELETE", `/sites/${a.id}`)).status, 200);
  const counts = (await call(e, "GET", "/workspace/state")).json.counts;
  assert.equal(counts.sites, 1);
  assert.equal(counts.tests, 0);
  assert.equal(counts.connections, 0);
});

test("records are isolated per workspace", async () => {
  const e = env();
  await ready(e);
  await ready(e, S2);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const b = (await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) })).json.site;
  const conn = (await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: b.id } })).json.connection;
  assert.equal((await call(e, "GET", `/sites/${a.id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "DELETE", `/sites/${a.id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "DELETE", `/connections/${conn.id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "GET", "/sites", { secret: S2 })).json.sites.length, 0);
});

test("forget also removes sites, tests and connections", async () => {
  const e = env();
  await ready(e);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  await call(e, "POST", `/sites/${a.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  await call(e, "POST", "/workspace/forget");
  for (const t of ["sites", "tests", "connections"]) assert.equal(Number(e.DB.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n), 0, t);
});

test("re-importing a changed network resets the status to declared", async () => {
  const e = env();
  await ready(e);
  const s = (await call(e, "POST", "/sites", { body: body() })).json.site;
  await call(e, "POST", `/sites/${s.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  const same = (await call(e, "POST", "/sites", { body: body() })).json.site;
  assert.equal(same.status, "tested", "same network keeps its tested status");
  const changed = (await call(e, "POST", "/sites", { body: body({ networkHash: "d".repeat(64) }) })).json.site;
  assert.equal(changed.status, "declared");
  assert.equal((await call(e, "GET", `/sites/${s.id}`)).json.tests.length, 1, "tests are kept");
});

test("site, test and connection writes are limited per workspace per day", async () => {
  const e = env({ WS_SITE_WRITES_DAY: "2", WS_TEST_WRITES_DAY: "2", WS_CONNECTION_WRITES_DAY: "1" });
  await ready(e);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const b = (await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) })).json.site;
  const third = await call(e, "POST", "/sites", { body: body({ networkUrl: "https://third.example/net" }) });
  assert.equal(third.status, 429);
  assert.equal(third.json.reason, "rate_limited");
  const t = { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" };
  assert.equal((await call(e, "POST", `/sites/${a.id}/tests`, { body: t })).status, 200);
  assert.equal((await call(e, "POST", `/sites/${a.id}/tests`, { body: t })).status, 200);
  assert.equal((await call(e, "POST", `/sites/${a.id}/tests`, { body: t })).status, 429);
  assert.equal((await call(e, "POST", "/connections", { body: { fromSiteId: a.id, toSiteId: b.id } })).status, 200);
  assert.equal((await call(e, "POST", "/connections", { body: { fromSiteId: b.id, toSiteId: a.id } })).status, 429);
});

test("a workspace holds at most the site cap, and only the latest tests per site are kept", async () => {
  const e = env({ WS_MAX_SITES: "2", WS_TESTS_KEPT: "3" });
  await ready(e);
  const a = (await call(e, "POST", "/sites", { body: body() })).json.site;
  await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) });
  const over = await call(e, "POST", "/sites", { body: body({ networkUrl: "https://third.example/net" }) });
  assert.equal(over.status, 409);
  assert.equal(over.json.reason, "too_many_sites");
  assert.equal((await call(e, "POST", "/sites", { body: body({ networkHash: "e".repeat(64) }) })).status, 200, "updating an existing site is fine");
  for (let i = 0; i < 5; i++) {
    await call(e, "POST", `/sites/${a.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: `2026-11-24T00:00:0${i}.000Z`, endedAt: `2026-11-24T00:00:0${i}.500Z` } });
  }
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM tests WHERE site_id=?").get(a.id).n), 3);
});

// Final review Important #1: actions, peer policy and allowed peers live in the manifest, so a
// manifest-only change also means the old test no longer applies.
test("re-importing a changed manifest resets the status to declared", async () => {
  const e = env();
  await ready(e);
  const s = (await call(e, "POST", "/sites", { body: body() })).json.site;
  await call(e, "POST", `/sites/${s.id}/tests`, { body: { outcome: "passed", steps: [], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" } });
  const changed = (await call(e, "POST", "/sites", { body: body({ manifestHash: "f".repeat(64) }) })).json.site;
  assert.equal(changed.status, "declared");
});

// Plan 3 minor, folded into Plan 4: import looks up one site instead of downloading the whole list.
test("GET /sites?networkUrl= returns at most that site", async () => {
  const e = env();
  await ready(e);
  await call(e, "POST", "/sites", { body: body() });
  await call(e, "POST", "/sites", { body: body({ networkUrl: MEND }) });
  const one = (await call(e, "GET", "/sites?networkUrl=" + encodeURIComponent(MEND))).json.sites;
  assert.deepEqual(one.map((s) => s.networkUrl), [MEND]);
  assert.deepEqual((await call(e, "GET", "/sites?networkUrl=" + encodeURIComponent("https://none.example/x"))).json.sites, []);
  assert.equal((await call(e, "GET", "/sites")).json.sites.length, 2);
});

test("a crafted snapshot (non-string agentCard.name, non-array downstream) is invalid_site", async () => {
  const e = env();
  await ready(e);
  for (const bad of [
    { ...snapshot, agentCard: { name: 7 } },
    { ...snapshot, privateFields: [{ agent: "a", downstream: 5, upstream: [] }] },
    { ...snapshot, agentCard: { name: "x", url: {} } },
    { ...snapshot, modelPolicy: { testedModels: [1] } },
    { ...snapshot, agents: [{ name: 1 }] },
    { ...snapshot, agents: "x" },
    { ...snapshot, peers: [{}] },
    { ...snapshot, name: ["x"] },
    { ...snapshot, edges: [1] },
    { ...snapshot, agents: [{ name: "a", tools: [3] }] },
  ]) {
    const r = await call(e, "POST", "/sites", { body: body({ snapshot: bad }) });
    assert.equal(r.status, 400, JSON.stringify(bad).slice(0, 120));
    assert.equal(r.json.reason, "invalid_site");
  }
  const ok = { ...snapshot, agents: [{ name: "a", description: "d", tools: ["b"] }], agentCard: { name: "Volt", url: "https://v.test" }, privateFields: [{ agent: "a", downstream: "*", upstream: ["x"] }], modelPolicy: null, peers: ["x"], modelHints: [] };
  assert.equal((await call(e, "POST", "/sites", { body: body({ snapshot: ok }) })).status, 200);
});

test("the race path records site.updated, not site.added", async () => {
  const e = env();
  await ready(e);
  await call(e, "POST", "/sites", { body: body() });
  // A second import whose existence check misses the row (as if a concurrent import inserted it).
  const prepare = e.DB.prepare.bind(e.DB);
  let missed = false;
  e.DB.prepare = (sql) => {
    const st = prepare(sql);
    if (!missed && /SELECT id, network_hash, manifest_hash FROM sites/.test(sql)) {
      missed = true;
      return { bind: () => ({ first: async () => null }) };
    }
    return st;
  };
  assert.equal((await call(e, "POST", "/sites", { body: body() })).status, 200);
  e.DB.prepare = prepare;
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  assert.equal(kinds.filter((k) => k === "site.added").length, 1);
  assert.equal(kinds.filter((k) => k === "site.updated").length, 1);
});
