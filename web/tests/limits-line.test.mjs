// Plan 7b Task 6: "at most" before runs, from the pinned runtime's own per-message limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RUNTIME_LIMITS, limitsLine } from "../src/lib/agentic/limits-line.js";

test("the line has the exact copy", () => {
  assert.equal(limitsLine(), "At most 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds per message, the pinned runtime's limits.");
});

test("the numbers match the pinned runtime", () => {
  const engine = readFileSync(new URL("../public/runtime/engine.js", import.meta.url), "utf8");
  const n = (re) => Number(engine.match(re)?.[1]);
  assert.equal(n(/maxRemoteCalls:\s*(\d+)/), RUNTIME_LIMITS.partnerCalls, "maxRemoteCalls");
  assert.equal(n(/maxCallsPerPeer:\s*(\d+)/), RUNTIME_LIMITS.perPartner, "maxCallsPerPeer");
  assert.equal(n(/maxAgentCalls:\s*(\d+)/), RUNTIME_LIMITS.agentCalls, "maxAgentCalls");
  assert.equal(Number(engine.match(/deadline:\s*Date\.now\(\)\s*\+\s*([\d_]+)/)?.[1].replaceAll("_", "")) / 1000, RUNTIME_LIMITS.seconds, "deadline");
});
