import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSnapshots } from "../src/lib/agentic/diff.js";
import { parseSiteInput } from "../src/lib/agentic/url.js";

const base = () => ({
  name: "n",
  frontMan: "front",
  description: "d",
  peerPolicy: "closed",
  allowedPeers: ["https://a.example"],
  bridge: false,
  actions: ["get_stock", "reserve"],
  agents: [
    { name: "front", description: "Front", tools: ["helper", "https://p.example/x"] },
    { name: "helper", description: "Helper", tools: [] },
  ],
  edges: [],
  peers: ["https://p.example/x"],
  mcps: [],
  privateFields: [{ agent: "front", downstream: ["a"], upstream: [] }],
  codedTools: false,
  modelHints: ["m"],
  modelPolicy: null,
  sources: { files: { manifest: "u1", network: "u2" }, origins: ["o"] },
  agentCard: null,
});

test("identical snapshots have no items", () => {
  assert.deepEqual(diffSnapshots(base(), base()), { items: [] });
});

test("an added partner, a removed action and a changed agent are listed", () => {
  const after = base();
  after.peers.push("https://q.example/y");
  after.actions = ["get_stock"];
  after.agents[1].description = "Helper, now different";
  assert.deepEqual(diffSnapshots(base(), after).items, [
    { kind: "agent", change: "changed", name: "helper" },
    { kind: "peer", change: "added", name: "https://q.example/y" },
    { kind: "action", change: "removed", name: "reserve" },
  ]);
});

test("a wildcard private field is reported as changed", () => {
  const after = base();
  after.privateFields = [{ agent: "front", downstream: "*", upstream: [] }];
  assert.deepEqual(diffSnapshots(base(), after).items, [{ kind: "private_field", change: "changed", name: "front: downstream" }]);
});

test("front agent, peers allowed, policy, coded tools and model policy are compared", () => {
  const after = base();
  after.frontMan = "helper";
  after.allowedPeers = [];
  after.peerPolicy = "open";
  after.codedTools = true;
  after.modelPolicy = { testedModels: ["x"], requiredCapabilities: [] };
  assert.deepEqual(
    diffSnapshots(base(), after).items.map((i) => i.kind + ":" + i.change),
    ["front_man:changed", "allowed_peer:removed", "peer_policy:changed", "coded_tools:changed", "model_policy:changed"],
  );
});

test("sources, agentCard, description and model hints never count as changes", () => {
  const after = base();
  after.sources = { files: { manifest: "x", network: "y" }, origins: ["z"] };
  after.agentCard = { name: "c", description: "", organization: "", url: "", version: "" };
  after.description = "other";
  after.modelHints = ["other"];
  assert.deepEqual(diffSnapshots(base(), after).items, []);
});

test("a snapshot from before Plan 3 (no trust fields) compares without errors", () => {
  const old = base();
  delete old.privateFields;
  delete old.codedTools;
  delete old.modelPolicy;
  const items = diffSnapshots(old, base()).items;
  assert.deepEqual(items, [], "fields the old snapshot never recorded are not changes (final review minor)");
});

// Deferred Plan 2 minor #13: a pasted manifest address means its site.
test("a pasted …/agent-manifest.json address means its site", () => {
  const p = parseSiteInput("https://voltparts-agentic.vercel.app/agent-manifest.json");
  assert.equal(p.ok, true);
  assert.equal(p.base, "https://voltparts-agentic.vercel.app");
  assert.equal(p.networkName, null);
  const sub = parseSiteInput("https://x.github.io/site/agent-manifest.json");
  assert.equal(sub.base, "https://x.github.io/site");
  assert.equal(parseSiteInput("https://x.example/parts.network.json").reason, "invalid_url");
});
