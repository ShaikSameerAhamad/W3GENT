// O1 Task 3: the header's health pill and the Overview's one next move, from real records only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { healthSummary, nextMove, CHECK_FIXES } from "../src/lib/app/site-health.js";

const IDS = ["https", "manifest_found", "manifest_cors", "manifest_valid", "network_found", "network_cors", "network_valid", "front_agent", "two_agents"];
const checks = (failAt = -1, detail = "agent-manifest.json has no CORS header") =>
  IDS.map((id, i) => (i === failAt ? { id, status: "failed", detail } : i > failAt && failAt >= 0 && failAt < 2 ? { id, status: "failed", detail: "not checked" } : { id, status: "passed", detail: "ok" }));

test("no stored check reads as not checked yet", () => {
  const h = healthSummary({ filesCheck: null });
  assert.equal(h.status, "unchecked");
  assert.equal(h.label, "Not checked yet");
  assert.equal(h.firstFailure, null);
});
test("all passing is healthy with the count", () => {
  const h = healthSummary({ filesCheck: { checks: checks(), checkedAt: "2026-12-02T10:00:00Z" } });
  assert.equal(h.status, "healthy");
  assert.equal(h.label, "Healthy · 9/9 checks");
  assert.equal(h.passed, 9);
});
test("a failure names the first one with its fix, and checks it never reached aren't counted as fixes", () => {
  const h = healthSummary({ filesCheck: { checks: checks(2), checkedAt: "x" } });
  assert.equal(h.status, "fix");
  assert.equal(h.label, "8/9 checks · 1 to fix");
  assert.equal(h.firstFailure.id, "manifest_cors");
  assert.equal(h.firstFailure.fix, CHECK_FIXES.manifest_cors);
  const early = healthSummary({ filesCheck: { checks: checks(1, "agent-manifest.json not found (404)"), checkedAt: "x" } });
  assert.equal(early.label, "1/9 checks · 1 to fix");
});
test("every check id has a fix sentence", () => {
  for (const id of IDS) assert.ok(typeof CHECK_FIXES[id] === "string" && CHECK_FIXES[id].length > 10, id);
});

const ok = { checks: checks(), checkedAt: "x" };
test("the next move is the first that applies, in order", () => {
  assert.equal(nextMove({ filesCheck: { checks: checks(2), checkedAt: "x" }, latestTest: null, capsCount: 0, listed: false }).id, "fix");
  assert.equal(nextMove({ filesCheck: ok, latestTest: null, capsCount: 0, listed: false }).id, "test");
  assert.equal(nextMove({ filesCheck: ok, latestTest: { outcome: "failed" }, capsCount: 0, listed: false }).id, "test");
  assert.equal(nextMove({ filesCheck: ok, latestTest: { outcome: "passed" }, capsCount: 0, listed: false }).id, "read");
  assert.equal(nextMove({ filesCheck: ok, latestTest: { outcome: "passed" }, capsCount: 3, listed: false }).id, "list");
  assert.equal(nextMove({ filesCheck: ok, latestTest: { outcome: "passed" }, capsCount: 3, listed: true }).id, "share");
  assert.equal(nextMove({ filesCheck: null, latestTest: null, capsCount: 0, listed: false }), null);
});
test("each next move says what to do and where it goes", () => {
  const m = nextMove({ filesCheck: { checks: checks(2), checkedAt: "x" }, latestTest: null, capsCount: 0, listed: false });
  assert.equal(m.text, CHECK_FIXES.manifest_cors);
  assert.equal(m.cta, "Show the fix");
  assert.equal(m.section, "health#checks");
  const s = nextMove({ filesCheck: ok, latestTest: { outcome: "passed" }, capsCount: 3, listed: true });
  assert.deepEqual([s.cta, s.section], ["Share one", "actions#shares"]);
});
