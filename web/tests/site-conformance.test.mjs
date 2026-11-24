import { test } from "node:test";
import assert from "node:assert/strict";
import { conformanceReport, CHECK_IDS } from "../src/lib/agentic/conformance.js";
import { modelFit } from "../src/lib/agentic/model-fit.js";

const ORIGIN = "https://site.example";
const snap = (over = {}) => ({
  agents: [{ name: "front" }, { name: "helper" }],
  edges: [
    { from: "front", to: "helper", kind: "agent" },
    { from: "front", to: "website_get_stock", kind: "action" },
  ],
  mcps: [],
  privateFields: [],
  ...over,
});
// The runtime puts the top page's host (W3GENT) in `origin` and the contacted site in `peerOrigin`.
const selfHop = { kind: "remote_call", phase: "end", origin: "w3gent.example", peerOrigin: "site.example", ok: true };
const partnerHop = { kind: "remote_call", phase: "end", origin: "w3gent.example", peerOrigin: "partner.example", ok: true };
const passed = (steps = [selfHop]) => ({ outcome: "passed", reason: null, steps });
const failed = (reason, steps = []) => ({ outcome: "failed", reason, steps });
const check = (id, args) => conformanceReport({ origin: ORIGIN, snapshot: snap(), test: null, ...args }).checks.find((c) => c.id === id);

test("the report has the seven checks in order", () => {
  const r = conformanceReport({ origin: ORIGIN, snapshot: snap(), test: null });
  assert.deepEqual(r.checks.map((c) => c.id), ["publish", "run", "grounded", "second_origin", "key_isolation", "private_context", "failures"]);
  assert.deepEqual(CHECK_IDS, r.checks.map((c) => c.id));
  for (const c of r.checks) {
    assert.equal(typeof c.title, "string");
    assert.ok(c.evidence.length > 0, c.id);
  }
});

test("publish", () => {
  const ok = check("publish", {});
  assert.equal(ok.status, "passed");
  assert.match(ok.evidence, /2-agent network served from https:\/\/site\.example/);
  assert.equal(check("publish", { snapshot: snap({ agents: [{ name: "front" }] }) }).status, "failed");
  assert.match(check("publish", { snapshot: snap({ agents: [{ name: "front" }] }) }).evidence, /one-agent network/);
  assert.equal(check("publish", { origin: "http://127.0.0.1:8790" }).status, "not_observable");
});

test("run", () => {
  assert.equal(check("run", {}).status, "not_run");
  const p = check("run", { test: passed() });
  assert.equal(p.status, "passed");
  assert.match(p.evidence, /its own default router isn't observable from outside/);
  const f = check("run", { test: failed("blocked_by_cors") });
  assert.equal(f.status, "failed");
  assert.match(f.evidence, /CORS/);
});

test("grounded", () => {
  assert.equal(check("grounded", {}).status, "declared");
  assert.equal(check("grounded", { snapshot: snap({ edges: [{ from: "front", to: "helper", kind: "agent" }] }) }).status, "failed");
  assert.equal(check("grounded", { snapshot: snap({ edges: [{ from: "front", to: "website_x", kind: "action" }] }) }).status, "failed");
  const used = passed([selfHop, { kind: "tool", phase: "end", tool: "website_get_stock", ok: true }]);
  assert.equal(check("grounded", { test: used }).status, "passed");
  const broken = passed([{ kind: "tool", phase: "end", tool: "website_get_stock", ok: false }]);
  assert.equal(check("grounded", { test: broken }).status, "declared");
  const mcpSnap = snap({ edges: [{ from: "front", to: "helper", kind: "agent" }, { from: "front", to: "https://tools.example/mcp", kind: "mcp" }], mcps: ["https://tools.example/mcp"] });
  assert.equal(check("grounded", { snapshot: mcpSnap, test: passed([{ kind: "tool", phase: "end", tool: "search", ok: true }]) }).status, "passed");
  assert.equal(check("grounded", { snapshot: mcpSnap, test: passed([{ kind: "tool", phase: "end", tool: "helper", ok: true }]) }).status, "declared", "an internal agent call is not a grounded capability");
});

test("second_origin", () => {
  assert.equal(check("second_origin", {}).status, "not_run");
  const p = check("second_origin", { test: passed([selfHop, partnerHop]) });
  assert.equal(p.status, "passed");
  assert.match(p.evidence, /loaded its exact network after your approval and it loaded partner\.example/);
  assert.equal(check("second_origin", { test: failed("timeout") }).status, "failed");
});

test("key_isolation is always the caller's job", () => {
  for (const t of [null, passed(), failed("cycle")]) {
    const c = check("key_isolation", { test: t });
    assert.equal(c.status, "caller");
    assert.match(c.evidence, /caller's job/);
  }
});

test("private_context", () => {
  assert.equal(check("private_context", {}).status, "not_run");
  const wild = check("private_context", { snapshot: snap({ edges: [...snap().edges, { from: "front", to: "https://partner.example/n", kind: "peer" }], privateFields: [{ agent: "front", downstream: "*", upstream: [] }] }), test: passed([selfHop, partnerHop]) });
  assert.equal(wild.status, "failed");
  assert.match(wild.evidence, /forwards every private field/);
  assert.equal(check("private_context", { test: failed("private_context_leak") }).status, "failed");
  assert.equal(check("private_context", { test: passed([selfHop, partnerHop]) }).status, "passed");
  const quiet = check("private_context", { test: passed([selfHop]) });
  assert.equal(quiet.status, "not_run");
  assert.match(quiet.evidence, /no partner was called in this test/);
});

test("failures", () => {
  const c = check("failures", {});
  assert.equal(c.status, "not_observable");
  assert.match(c.evidence, /caller's runtime's job/);
  assert.match(check("failures", { test: failed("cycle") }).evidence, /stopped with a visible error: cycle/);
  assert.doesNotMatch(check("failures", { test: failed("timeout") }).evidence, /stopped with a visible error/);
});

test("nothing unobserved is passed", () => {
  const snapshots = [snap(), snap({ agents: [{ name: "a" }] }), snap({ edges: [] }), snap({ privateFields: [{ agent: "front", downstream: "*", upstream: [] }] })];
  const tests = [null, passed([]), passed([selfHop]), passed([selfHop, partnerHop]), failed("cycle"), failed("private_context_leak")];
  for (const snapshot of snapshots) {
    for (const t of tests) {
      const r = conformanceReport({ origin: ORIGIN, snapshot, test: t });
      for (const c of r.checks) {
        if (c.status !== "passed") continue;
        if (c.id === "run" || c.id === "second_origin") assert.equal(t?.outcome, "passed", c.id);
        if (c.id === "grounded") assert.ok(t?.steps.some((s) => s.kind === "tool" && s.ok), c.id);
        if (c.id === "private_context") assert.ok(t?.outcome === "passed" && t.steps.some((s) => s.peerOrigin === "partner.example"), c.id);
        assert.notEqual(c.id, "key_isolation");
        assert.notEqual(c.id, "failures");
      }
    }
  }
});

test("modelFit", () => {
  assert.deepEqual(modelFit(null, "m"), { fit: "no_policy", tested: [] });
  assert.deepEqual(modelFit({ testedModels: [], requiredCapabilities: [] }, "m"), { fit: "no_policy", tested: [] });
  assert.deepEqual(modelFit({ testedModels: ["a", "b"], requiredCapabilities: [] }, "b"), { fit: "ok", tested: ["a", "b"] });
  assert.deepEqual(modelFit({ testedModels: ["a", "b"], requiredCapabilities: [] }, "c"), { fit: "outside", tested: ["a", "b"] });
});
