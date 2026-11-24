import { test } from "node:test";
import assert from "node:assert/strict";
import { preflightLiveTest } from "../src/lib/agentic/preflight.js";

const site = { base: "https://peer.example", networkName: "net", networkHash: "a".repeat(64) };

test("a live test starts only if the site still serves the network that was imported", async () => {
  const same = await preflightLiveTest(site, { inspect: async () => ({ ok: true, networkHash: "a".repeat(64) }) });
  assert.deepEqual(same, { ok: true });
  const changed = await preflightLiveTest(site, { inspect: async () => ({ ok: true, networkHash: "b".repeat(64) }) });
  assert.deepEqual(changed, { ok: false, reason: "network_changed" });
  const redirected = await preflightLiveTest(site, { inspect: async () => ({ ok: false, reason: "policy_refused", detail: "it redirects" }) });
  assert.deepEqual(redirected, { ok: false, reason: "policy_refused", detail: "it redirects" });
});
