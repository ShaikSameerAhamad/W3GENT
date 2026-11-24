// Tests for the Plan 3 final-review findings (each failed before its fix).
import { test } from "node:test";
import assert from "node:assert/strict";
import { changeDecision } from "../src/lib/agentic/diff.js";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";
import { conformanceReport } from "../src/lib/agentic/conformance.js";

const snap = (over = {}) => ({
  frontMan: "front",
  agents: [{ name: "front", description: "F", tools: [] }, { name: "helper", description: "H", tools: [] }],
  edges: [{ from: "front", to: "helper", kind: "agent" }, { from: "front", to: "website_a", kind: "action" }],
  peers: [],
  actions: ["a"],
  mcps: [],
  allowedPeers: [],
  peerPolicy: "closed",
  privateFields: [],
  codedTools: false,
  modelPolicy: null,
  ...over,
});
const rec = (over = {}) => ({ manifestHash: "m1", networkHash: "n1", snapshot: snap(), ...over });

// Important #1: a change only in the manifest (new actions, open peer policy) is reviewed too.
test("a manifest-only change is reviewed", () => {
  const d = changeDecision(rec(), rec({ manifestHash: "m2", snapshot: snap({ actions: ["a", "delete_everything"] }) }));
  assert.equal(d.kind, "review");
  assert.deepEqual(d.items, [{ kind: "action", change: "added", name: "delete_everything" }]);
});

// Important #6: the cosmetic path is pinned.
test("changed files with nothing W3GENT reads changed are cosmetic", () => {
  assert.equal(changeDecision(rec(), rec({ networkHash: "n2" })).kind, "cosmetic");
  assert.equal(changeDecision(rec(), rec({ manifestHash: "m2" })).kind, "cosmetic");
  assert.equal(changeDecision(rec(), rec()).kind, "same");
  assert.equal(changeDecision(undefined, rec()).kind, "new");
});

// Minor folded in by the same code: an old snapshot that never recorded a field doesn't invent changes.
test("fields an older snapshot never recorded are not listed as added", () => {
  const old = snap();
  delete old.privateFields;
  delete old.codedTools;
  delete old.modelPolicy;
  const d = changeDecision(rec({ snapshot: old }), rec({ networkHash: "n2", snapshot: snap({ privateFields: [{ agent: "front", downstream: ["x"], upstream: [] }] }) }));
  assert.equal(d.kind, "cosmetic");
});

// Important #7: the runtime treats any "*" in an allow list as a wildcard.
test("a wildcard written inside a list or string is a wildcard", () => {
  const m = { networks: [{ name: "n", front_man: "a", hocon: "./n.json" }] };
  const s = buildSnapshot(
    m,
    {
      tools: [
        { name: "a", allow: { to_downstream: { sly_data: ["order_id", "*"] } } },
        { name: "b", allow: { to_downstream: { sly_data: "*,x" }, to_upstream: { sly_data: ["*"] } } },
        { name: "c", allow: { to_downstream: { sly_data: ["order_id"] } } },
      ],
    },
    "n",
  );
  assert.deepEqual(s.privateFields.map((p) => [p.agent, p.downstream, p.upstream]), [["a", "*", []], ["b", "*", "*"], ["c", ["order_id"], []]]);
});

test("a wildcard fails the private-context check only on an agent that calls a partner", () => {
  const withPeer = snap({ edges: [...snap().edges, { from: "front", to: "https://p.example/x", kind: "peer" }], privateFields: [{ agent: "front", downstream: "*", upstream: [] }] });
  assert.equal(conformanceReport({ origin: "https://s.example", snapshot: withPeer, test: null }).checks.find((c) => c.id === "private_context").status, "failed");
  const internal = snap({ privateFields: [{ agent: "front", downstream: "*", upstream: [] }] });
  assert.equal(conformanceReport({ origin: "https://s.example", snapshot: internal, test: null }).checks.find((c) => c.id === "private_context").status, "not_run");
});

// Important #5: a shared report never speaks to a stranger as if they ran the test.
test("a shared report says the sharer's browser reported it", () => {
  const steps = [{ kind: "remote_call", phase: "end", origin: "w3gent.example", peerOrigin: "partner.example", ok: true }];
  const r = conformanceReport({ origin: "https://s.example", snapshot: snap(), test: { outcome: "passed", reason: null, steps }, viewer: "shared" });
  const text = r.checks.map((c) => c.evidence).join(" ");
  assert.doesNotMatch(text, /Seen in this browser|your approval|your router|your key/);
  assert.match(text, /Reported by the sharer's browser/);
  const own = conformanceReport({ origin: "https://s.example", snapshot: snap(), test: { outcome: "passed", reason: null, steps } });
  assert.match(own.checks.map((c) => c.evidence).join(" "), /Seen in this browser/);
});
