import { test } from "node:test";
import assert from "node:assert/strict";
import { readiness, READINESS_IDS, AGENTIFY_URL } from "../src/lib/agentic/readiness.js";

const snap = (over = {}) => ({
  agents: [{ name: "front" }, { name: "helper" }],
  edges: [{ from: "front", to: "helper", kind: "agent" }, { from: "front", to: "website_get", kind: "action" }],
  peers: [],
  allowedPeers: [],
  peerPolicy: "closed",
  ...over,
});
const ok = (over = {}) => ({ ok: true, snapshot: snap(over) });
const parsed = { ok: true, origin: "https://shop.example" };
const status = (r) => Object.fromEntries(r.items.map((i) => [i.id, i.status]));
const run = (over = {}) => readiness({ parsed, inspect: ok(), verification: { status: "verified" }, latestTest: { outcome: "passed" }, listing: { status: "listed" }, ...over });

test("items come in order, each with a title and a one-sentence fix", () => {
  const r = run();
  assert.deepEqual(r.items.map((i) => i.id), READINESS_IDS);
  assert.deepEqual(READINESS_IDS, ["https", "manifest", "cors", "network_valid", "two_agents", "grounded", "peer_policy", "owner_verified", "live_test", "listed"]);
  for (const i of r.items) {
    assert.ok(i.title.length > 0, i.id);
    assert.ok(i.fix.length > 0 && !/\.\s+\S/.test(i.fix.replace(/https?:\/\/\S+/g, "")), "one sentence: " + i.fix);
  }
  assert.ok(Object.values(status(r)).every((s) => s === "done"));
});

test("https", () => {
  assert.equal(status(run({ parsed: { ok: false, reason: "https_required" } })).https, "failed");
  assert.equal(status(run({ parsed: { ok: false, reason: "invalid_url" }, inspect: null })).https, "failed");
});

test("a CORS failure marks cors failed and later items todo", () => {
  const r = readiness({ parsed, inspect: { ok: false, reason: "blocked_by_cors" }, verification: null, latestTest: null, listing: null });
  const s = status(r);
  assert.equal(s.cors, "failed");
  assert.equal(s.manifest, "todo", "unknown: the browser couldn't read it");
  for (const id of ["network_valid", "two_agents", "grounded", "peer_policy", "owner_verified", "live_test", "listed"]) assert.equal(s[id], "todo", id);
  assert.match(r.items.find((i) => i.id === "cors").fix, /Access-Control-Allow-Origin/);
  assert.equal(r.canList, false);
});

test("a missing manifest points to the agentify guide", () => {
  const r = readiness({ parsed, inspect: { ok: false, reason: "manifest_not_found" }, verification: null, latestTest: null, listing: null });
  assert.equal(status(r).manifest, "failed");
  assert.ok(r.items.find((i) => i.id === "manifest").fix.includes(AGENTIFY_URL));
  assert.equal(AGENTIFY_URL, "https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website");
});

test("an invalid network fails network_valid with the manifest and CORS done", () => {
  const s = status(readiness({ parsed, inspect: { ok: false, reason: "network_invalid", detail: "bad" }, verification: null, latestTest: null, listing: null }));
  assert.deepEqual([s.manifest, s.cors, s.network_valid], ["done", "done", "failed"]);
});

test("two agents and a grounded capability", () => {
  assert.equal(status(run({ inspect: ok({ agents: [{ name: "front" }] }) })).two_agents, "failed");
  assert.equal(status(run({ inspect: ok({ edges: [{ from: "front", to: "helper", kind: "agent" }] }) })).grounded, "failed");
  assert.equal(status(run({ inspect: ok({ edges: [{ from: "front", to: "https://t.example/mcp", kind: "mcp" }] }) })).grounded, "done");
});

test("a declared partner outside the allowed peers fails peer_policy", () => {
  const bad = ok({ peers: ["https://partner.example/net"], allowedPeers: [] });
  assert.equal(status(run({ inspect: bad })).peer_policy, "failed");
  const good = ok({ peers: ["https://partner.example/net"], allowedPeers: ["https://partner.example"] });
  assert.equal(status(run({ inspect: good })).peer_policy, "done");
  assert.equal(status(run({ inspect: ok({ peers: ["https://partner.example/net"], peerPolicy: "open" }) })).peer_policy, "done");
});

test("owner, live test and listing", () => {
  const s = status(run({ verification: { status: "pending" }, latestTest: { outcome: "failed" }, listing: { status: "hidden" } }));
  assert.deepEqual([s.owner_verified, s.live_test, s.listed], ["todo", "failed", "failed"]);
  const none = status(run({ verification: null, latestTest: null, listing: null }));
  assert.deepEqual([none.owner_verified, none.live_test, none.listed], ["todo", "todo", "todo"]);
});

// What the server requires to list (files check + verified owner); grounded, peer_policy and the
// live test are recommended, shown but not blocking.
test("canList needs exactly what the server requires", () => {
  assert.equal(run({ latestTest: null, listing: null }).canList, true);
  assert.equal(run({ verification: { status: "pending" }, listing: null }).canList, false);
  assert.equal(run({ inspect: ok({ agents: [{ name: "front" }] }), listing: null }).canList, false);
  assert.equal(run({ inspect: { ok: false, reason: "blocked_by_cors" }, listing: null }).canList, false);
  assert.equal(run({ inspect: ok({ peers: ["https://p.example/n"] }), listing: null }).canList, true, "peer_policy is recommended");
  assert.equal(run({ inspect: ok({ edges: [{ from: "front", to: "helper", kind: "agent" }] }), listing: null }).canList, true, "grounded is recommended");
  for (const id of ["grounded", "peer_policy", "live_test"]) assert.match(run().items.find((i) => i.id === id).title, /\(recommended\)$/, id);
});
