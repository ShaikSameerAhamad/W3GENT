import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { WEB, haveOffline, buildTemp, tempWeb, skipReason } from "./build-helper.mjs";

const lf = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

test("patch matches the providers' copy", () => {
  assert.equal(lf(join(WEB, "agent", "patches", "patch-foundation.mjs")), lf(join(WEB, "..", "provider-sites", "shared", "patch-foundation.mjs")));
});

test("renderManifest substitutes origin", async () => {
  const { renderManifest } = await import("../agent/build-agent.mjs");
  const out = JSON.parse(renderManifest('{"u":"{{ORIGIN}}/api/llm/v1"}', "http://127.0.0.1:3000"));
  assert.equal(out.u, "http://127.0.0.1:3000/api/llm/v1");
  assert.throws(() => renderManifest("{not json", "http://x"));
});

test("build produces a patched runtime and network", { skip: skipReason(haveOffline) }, async () => {
  const dir = await buildTemp();
  const manifest = JSON.parse(readFileSync(join(dir, "public", "agent-manifest.json"), "utf8"));
  assert.equal(manifest.llm_router.publisher_funded, true);
  assert.notEqual(manifest.llm_router.byok_router, manifest.llm_router.base_url);
  // The runtime's own router rules; only the NVIDIA preset is added to it.
  assert.ok(!readFileSync(join(dir, "public", "runtime", "llm.js"), "utf8").includes("W3GENT"));
  assert.ok(readFileSync(join(dir, "public", "runtime", "ui.js"), "utf8").includes("w3gent-nvidia-router"));
  JSON.parse(readFileSync(join(dir, "public", "w3gent.network.json"), "utf8"));
  // Differentiator 7: the manifest says where W3GENT's public tools are, in the discovery files too.
  assert.equal(manifest.agent_mcp.available, true);
  assert.match(manifest.agent_mcp.url, /\/mcp$/);
  assert.deepEqual(manifest.agent_mcp.tools, ["search_sites", "check_site", "list_watchable", "start_watch", "list_events", "poll_events", "subscribe_webhook", "unsubscribe_webhook"]);
  assert.match(manifest.agent_mcp.note, /not a remote chat/);
  assert.match(manifest.agent_mcp.note, /MCP Events/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "public", "agent-mcp.json"), "utf8")), manifest.agent_mcp);
  assert.ok(existsSync(join(dir, "public", "runtime", "LICENSE.txt")));
});

test("wrong pin fails", async () => {
  const { buildAgent } = await import("../agent/build-agent.mjs");
  const fake = mkdtempSync(join(tmpdir(), "w3gent-fakepin-"));
  mkdirSync(join(fake, "skills"), { recursive: true });
  writeFileSync(join(fake, "skills", "x.txt"), "x");
  const git = (...a) => spawnSync("git", a, { cwd: fake, encoding: "utf8" });
  git("init", "-q");
  git("add", ".");
  git("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "x");
  assert.throws(() => buildAgent({ webRoot: tempWeb(), offlineDir: fake, quiet: true }), /Official runtime mismatch/);
});

test("in CI the agent build never skips; it fetches the pinned runtime instead", async () => {
  const { skipReason, offlineDirFor } = await import("./build-helper.mjs");
  assert.equal(skipReason(false, { CI: "true" }), false);
  assert.equal(offlineDirFor(false), undefined, "without a local copy, buildAgent clones the pin itself");
  assert.equal(typeof skipReason(false, {}), "string", "locally it may still skip with a reason");
  assert.equal(skipReason(true, {}), false);
});
