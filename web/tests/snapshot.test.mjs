import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";

const manifest = (extra = {}) => ({ networks: [{ name: "n", front_man: "a", hocon: "./n.network.json", ...extra.entry }], ...extra.top });
const network = (tools, top = {}) => ({ ...top, tools });

test("allow rules become privateFields", () => {
  const s = buildSnapshot(
    manifest(),
    network([
      { name: "a", allow: { to_downstream: { sly_data: ["order_id"] } }, tools: ["b"] },
      { name: "b", allow: { to_downstream: { sly_data: "*" }, to_upstream: { sly_data: ["receipt"] } } },
      { name: "c" },
    ]),
    "n",
  );
  assert.deepEqual(s.privateFields, [
    { agent: "a", downstream: ["order_id"], upstream: [] },
    { agent: "b", downstream: "*", upstream: ["receipt"] },
  ]);
});

test("model hints and policy are read and capped", () => {
  const s = buildSnapshot(
    manifest({ entry: { model_policy: { tested_models: ["x", 5, {}, "<script>"], required_capabilities: Array(30).fill("tool_calling") } } }),
    network([{ name: "a", llm_config: { model_name: "m2" } }, { name: "b", llm_config: { model_name: "m1" } }], { llm_config: { model_name: "m1" } }),
    "n",
  );
  assert.deepEqual(s.modelHints, ["m1", "m2"]);
  assert.deepEqual(s.modelPolicy.testedModels, ["x", "<script>"]);
  assert.equal(s.modelPolicy.requiredCapabilities.length, 20);
  const top = buildSnapshot(manifest({ top: { model_policy: { tested_models: ["y"] } } }), network([{ name: "a" }]), "n");
  assert.deepEqual(top.modelPolicy, { testedModels: ["y"], requiredCapabilities: [] });
  assert.equal(buildSnapshot(manifest(), network([{ name: "a" }]), "n").modelPolicy, null);
  const long = buildSnapshot(manifest({ top: { model_policy: { tested_models: ["z".repeat(500)] } } }), network([{ name: "a" }]), "n");
  assert.equal(long.modelPolicy.testedModels[0].length, 100);
});

test("codedTools is true only with coded_tools", () => {
  assert.equal(buildSnapshot(manifest({ top: { coded_tools: { bundle: "./t.js" } } }), network([{ name: "a" }]), "n").codedTools, true);
  assert.equal(buildSnapshot(manifest(), network([{ name: "a" }]), "n").codedTools, false);
});
