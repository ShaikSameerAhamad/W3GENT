import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { WEB, haveOffline, buildTemp, tempWeb, skipReason } from "./build-helper.mjs";

const lf = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

// A visitor's own key goes straight to the provider they chose, never through a server of ours
// (challenge office hours, 17 Dec 2026: breaking this "disqualifies the entry").
test("no page may send anything to a key relay", async () => {
  const { ROUTER_ORIGINS } = await import("../src/server/security-headers.js");
  for (const origin of ROUTER_ORIGINS) assert.doesNotMatch(origin, /vercel\.app|workers\.dev|w3gent/, origin);
  assert.ok(!existsSync(join(WEB, "agent", "patches", "patch-foundation.mjs")));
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
  // The runtime's own router rules, and its own key presets: each points at the provider itself.
  assert.ok(!readFileSync(join(dir, "public", "runtime", "llm.js"), "utf8").includes("W3GENT"));
  globalThis.location = new URL("https://w3gent.vercel.app/");
  const ui = await import(pathToFileURL(join(dir, "public", "runtime", "ui.js")).href);
  assert.ok(ui.API_KEY_PROVIDERS.length > 3);
  for (const p of ui.API_KEY_PROVIDERS) assert.doesNotMatch(p.router, /vercel\.app|workers\.dev|w3gent/, p.name);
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

// Plan 8: each helper agent names its own site tools (website_<action> with a toolbox entry), so the
// official Stage 1 check sees which agent holds a real tool. The front agent only hands over, except
// that it starts a partner site's complete watch request itself (21 Dec 2026: two fewer AI calls).
test("each helper agent names its site tools, and together they cover every action", { skip: skipReason(haveOffline) }, async () => {
  const dir = await buildTemp();
  const net = JSON.parse(readFileSync(join(dir, "public", "w3gent.network.json"), "utf8"));
  const manifest = JSON.parse(readFileSync(join(dir, "public", "agent-manifest.json"), "utf8"));
  const agent = (n) => net.tools.find((t) => t.name === n);
  const site = (n) => (agent(n).tools || []).filter((t) => String(t).startsWith("website_"));
  assert.deepEqual(site("front_coordinator"), ["website_start_watch"]);
  assert.deepEqual(site("capability_specialist").sort(), ["website_list_capabilities", "website_prepare_share", "website_publish_share", "website_revoke_share"]);
  assert.ok(site("watch_specialist").includes("website_list_watches"));
  assert.ok(site("network_specialist").includes("website_get_partner_links"));
  const listed = new Set(["network_specialist", "capability_specialist", "watch_specialist"].flatMap(site));
  assert.deepEqual([...listed].map((t) => t.slice(8)).sort(), [...manifest.actions.agentTools].sort());
  for (const t of listed) assert.equal(agent(t)?.toolbox, t, `toolbox entry for ${t}`);
});
