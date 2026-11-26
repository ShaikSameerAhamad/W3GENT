// Plan 7b Task 6: "at most" before runs, from the pinned runtime's own per-message limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { haveOffline, buildTemp, skipReason } from "./build-helper.mjs";
import { RUNTIME_LIMITS, limitsLine } from "../src/lib/agentic/limits-line.js";

test("the line has the exact copy", () => {
  assert.equal(limitsLine(), "At most 24 agent calls, 4 partner calls (1 per partner site) and 90 seconds per message, the pinned runtime's limits.");
});

// The runtime is copied into public/ by the build (not in git): use that copy, or build one, which
// in CI clones the pinned runtime itself (as the conformance tests do).
const LOCAL = new URL("../public/runtime/engine.js", import.meta.url);
const local = existsSync(LOCAL);
test("the numbers match the pinned runtime", { skip: local ? false : skipReason(haveOffline) }, async () => {
  const engine = local ? readFileSync(LOCAL, "utf8") : readFileSync(join(await buildTemp(), "public", "runtime", "engine.js"), "utf8");
  const n = (re) => Number(engine.match(re)?.[1]);
  assert.equal(n(/maxRemoteCalls:\s*(\d+)/), RUNTIME_LIMITS.partnerCalls, "maxRemoteCalls");
  assert.equal(n(/maxCallsPerPeer:\s*(\d+)/), RUNTIME_LIMITS.perPartner, "maxCallsPerPeer");
  assert.equal(n(/maxAgentCalls:\s*(\d+)/), RUNTIME_LIMITS.agentCalls, "maxAgentCalls");
  assert.equal(Number(engine.match(/deadline:\s*Date\.now\(\)\s*\+\s*([\d_]+)/)?.[1].replaceAll("_", "")) / 1000, RUNTIME_LIMITS.seconds, "deadline");
});
