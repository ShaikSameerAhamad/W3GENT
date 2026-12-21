import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { haveOffline, buildTemp, skipReason } from "./build-helper.mjs";
import { pathToFileURL } from "node:url";

const ORIGIN = "https://w3gent.example";
let dir;
let buildLog = "";
const read = (f) => readFileSync(join(dir, "public", f), "utf8");
const skip = skipReason(haveOffline);

before(async () => {
  if (!skip) ({ dir, log: buildLog } = await buildTemp(ORIGIN, { withLog: true }));
});

test("manifest names an exact network and front agent", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  const network = JSON.parse(read("w3gent.network.json"));
  assert.equal(manifest.networks[0].name, "w3gent");
  assert.ok(network.tools.some((t) => t.name === manifest.networks[0].front_man));
});

test("two or more agents with delegation", { skip }, () => {
  const network = JSON.parse(read("w3gent.network.json"));
  const names = network.tools.map((t) => t.name);
  const front = network.tools.find((t) => t.name === "front_coordinator");
  for (const s of ["network_specialist", "capability_specialist", "watch_specialist"]) {
    assert.ok(front.tools.includes(s), "front_coordinator should delegate to " + s);
    assert.ok(names.includes(s), s + " should exist");
  }
});

test("no secrets in public files", { skip }, () => {
  for (const f of ["agent-manifest.json", "w3gent.network.json", "links.json"]) {
    assert.doesNotMatch(read(f), /nvapi-|sk-|otk_|BACKEND|Bearer /, f);
  }
});

test("router is the own free endpoint", { skip }, () => {
  const url = JSON.parse(read("agent-manifest.json")).llm_router.base_url;
  assert.ok(url.startsWith(ORIGIN));
  assert.ok(url.endsWith("/api/llm/v1"));
});

const PROVIDERS = ["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"];
const PROVIDER_NETWORKS = ["https://voltparts-agentic.vercel.app/parts_supply", "https://mendwell-agentic.vercel.app/repair_service"];

test("provider peers are allowed and referenced", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  const network = JSON.parse(read("w3gent.network.json"));
  assert.deepEqual(manifest.allowed_peers, PROVIDERS);
  const specialist = network.tools.find((t) => t.name === "network_specialist");
  for (const url of PROVIDER_NETWORKS) assert.ok(specialist.tools.includes(url), url);
  assert.equal(network.link_labels["https://voltparts-agentic.vercel.app/parts_supply"], "VoltParts");
  assert.equal(network.link_labels["https://mendwell-agentic.vercel.app/repair_service"], "Mendwell");
});

test("the build has no warnings", { skip }, () => {
  assert.doesNotMatch(buildLog, /WARNING:/);
});

test("no agent passes private context downstream", { skip }, async () => {
  const kernel = await import(pathToFileURL(join(dir, "public", "runtime", "kernel.js")).href);
  const network = JSON.parse(read("w3gent.network.json"));
  for (const spec of network.tools) {
    const allowed = kernel.allowedDownstreamSly(spec);
    assert.ok(allowed == null || (Array.isArray(allowed) ? allowed.length === 0 : Object.keys(allowed).length === 0), spec.name);
  }
});

test("every site action schema passes the runtime's own checkSchema", { skip }, async () => {
  const actions = await import(pathToFileURL(join(dir, "public", "runtime", "actions.js")).href);
  const { registerActions } = await import(pathToFileURL(join(dir, "public", "site-actions.js")).href);
  const registered = [];
  registerActions({ register: (a) => registered.push(a) });
  assert.ok(registered.length >= 8);
  for (const a of registered) assert.doesNotThrow(() => actions.checkSchema(a.inputSchema), a.name);
});

// Plan 6 Task 8: the watch specialist works with watches.
test("the manifest offers the watch actions, and the watch specialist uses them", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  for (const t of ["list_watches", "prepare_watch", "activate_watch", "pause_watch"]) assert.ok(manifest.actions.agentTools.includes(t), t);
  const network = JSON.parse(read("w3gent.network.json"));
  const specialist = network.tools.find((t) => t.name === "watch_specialist");
  for (const t of ["website_list_watches", "website_prepare_watch", "website_activate_watch", "website_pause_watch"]) assert.match(specialist.instructions, new RegExp(t));
  assert.doesNotMatch(specialist.instructions, /aren't available/);
  assert.match(specialist.instructions, /never a reservation/);
});

// Plan 7 Task 4: when another site calls W3GENT, its agents use the two bridge actions.
test("agentTools has list_public_watchable and start_watch, and watch_specialist names them", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  for (const t of ["list_public_watchable", "start_watch"]) assert.ok(manifest.actions.agentTools.includes(t), t);
  const network = JSON.parse(read("w3gent.network.json"));
  const specialist = network.tools.find((t) => t.name === "watch_specialist");
  assert.match(specialist.instructions, /website_list_public_watchable/);
  assert.match(specialist.instructions, /website_start_watch/);
  assert.match(specialist.instructions, /never send names, emails or chat text/);
  assert.match(specialist.instructions, /never claim a watch started without its id/);
  const front = network.tools.find((t) => t.name === "front_coordinator");
  assert.match(front.instructions, /call website_start_watch yourself with them/);
  assert.match(front.instructions, /including any other request from another site to watch something/);
});

// Plan 5 Task 7: the capability specialist works with capabilities and shares.
test("the manifest offers the capability and share actions, and the capability specialist uses them", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  for (const t of ["list_capabilities", "prepare_share", "publish_share", "revoke_share"]) assert.ok(manifest.actions.agentTools.includes(t), t);
  const network = JSON.parse(read("w3gent.network.json"));
  const specialist = network.tools.find((t) => t.name === "capability_specialist");
  for (const t of ["website_list_capabilities", "website_prepare_share", "website_publish_share", "website_revoke_share"]) assert.match(specialist.instructions, new RegExp(t));
  assert.doesNotMatch(specialist.instructions, /aren't available/);
});

// Plan 4 Task 7: the agent can search the open index; Otari stays the bring-your-own-key router.
test("the manifest offers search_index and keeps Otari as its BYOK router", { skip }, () => {
  const manifest = JSON.parse(read("agent-manifest.json"));
  assert.ok(manifest.actions.agentTools.includes("search_index"));
  assert.equal(manifest.llm_router.byok_router, "https://api.otari.ai/api/v1");
  const network = JSON.parse(read("w3gent.network.json"));
  const specialist = network.tools.find((t) => t.name === "network_specialist");
  assert.match(specialist.instructions, /website_search_index/);
});
