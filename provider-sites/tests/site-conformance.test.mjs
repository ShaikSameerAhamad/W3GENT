// Site-level conformance on the sites as Vercel builds them (node scripts/build-local.mjs <site>):
// the official build check, a grounded website_* read through the runtime with a scripted model,
// irreversible actions only with a confirmation callback, and an invalid network rejected
// before any model call. Peer checks live in linking-conformance.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const RT = path.join(ROOT, ".build", "voltparts", "public", "runtime");
const load = (f) => import(pathToFileURL(path.join(RT, f)).href);
const { ActionRegistry } = await load("actions.js");
const { AgentNetwork, validateNetwork } = await load("kernel.js");
const { buildToolTable, runAgent } = await load("runner.js");
const { TraceBus } = await load("trace.js");
const { Engine } = await load("engine.js");
const { ScriptedModel } = await import(pathToFileURL(path.join(ROOT, ".build", "voltparts", ".official", "skills", "agentify-website", "templates", "tests", "scripted_model.mjs")).href);

const SITES = {
  voltparts: { origin: "https://voltparts-agentic.vercel.app", network: "parts_supply", type: "parts", read: "get_parts_catalog", irreversible: "reserve_part", api: { "/api/catalog": { ok: true, parts: [{ sku: "BAT-PXL7A-01", price: 1250 }], devices: [] } } },
  mendwell: { origin: "https://mendwell-agentic.vercel.app", network: "repair_service", type: "repair", read: "list_repair_services", irreversible: "book_appointment", api: { "/api/services": { ok: true, services: [{ id: "battery", labor: 549 }], devices: [] } } },
};
const pub = (site, file) => path.join(ROOT, ".build", site, "public", file);

async function siteContext(site, confirm) {
  const s = SITES[site];
  const config = JSON.parse(readFileSync(pub(site, `${s.network}.network.json`), "utf8"));
  const manifest = JSON.parse(readFileSync(pub(site, "agent-manifest.json"), "utf8"));
  const network = new AgentNetwork(config, s.network);
  globalThis.document = { body: { dataset: { type: s.type } } };
  globalThis.fetch = async (url) => {
    const key = Object.keys(s.api).find((k) => String(url).startsWith(k));
    return new Response(JSON.stringify(s.api[key] ?? { ok: false }), { headers: { "content-type": "application/json" } });
  };
  const registry = new ActionRegistry();
  const mod = await import(pathToFileURL(pub(site, "site-actions.js")).href);
  await mod.registerActions({ register: registry.register.bind(registry, { base: s.origin + "/", network: s.network }) });
  return (model) => ({
    network, manifest, actions: registry, baseOrigin: s.origin + "/", displayOrigin: new URL(s.origin).host,
    trace: new TraceBus(), isTop: true, frontMan: network.findFrontMan(), history: [], llm: model, confirmWebsiteActions: confirm,
  });
}

for (const site of Object.keys(SITES)) {
  const s = SITES[site];

  test(`${site}: the official build check passes on the built network`, () => {
    const official = path.join(ROOT, ".build", site, ".official", "skills", "agentify-website", "scripts", "build_network.mjs");
    assert.ok(existsSync(official), `run node scripts/build-local.mjs ${site} first`);
    const out = execFileSync(process.execPath, [official, path.join(ROOT, ".build", site, "public", `${s.network}.hocon`), "--manifest", pub(site, "agent-manifest.json"), "--check"], { encoding: "utf8" });
    assert.match(out, /OK: these files are up to date/);
    const config = JSON.parse(readFileSync(pub(site, `${s.network}.network.json`), "utf8"));
    assert.deepEqual(validateNetwork(new AgentNetwork(config, s.network)).errors, []);
  });

  test(`${site}: the front agent reads through website_${s.read} and gets status succeeded`, async () => {
    const context = await siteContext(site, async () => true);
    const model = new ScriptedModel([{ tool: `website_${s.read}`, arguments: {} }, { text: "Here is what I found." }]);
    const ctx = context(model);
    const result = await runAgent(ctx, ctx.frontMan, "What do you offer?", null, []);
    assert.ok(model.toolNames(0).includes(`website_${s.read}`));
    assert.equal(model.toolResults(1)[0].status, "succeeded");
    assert.match(result.text, /found/);
  });

  test(`${site}: website_${s.irreversible} is offered only with a confirmation callback`, async () => {
    const tools = async (confirm) => {
      const ctx = (await siteContext(site, confirm))(new ScriptedModel([]));
      const table = await buildToolTable(ctx, ctx.network.getAgentSpec(ctx.frontMan), [], null);
      return table.toolByName;
    };
    assert.equal((await tools(undefined)).get(`website_${s.irreversible}`), undefined);
    assert.ok((await tools(async () => false)).get(`website_${s.irreversible}`));
  });

  test(`${site}: an invalid published network is rejected before any model call`, async () => {
    const manifest = JSON.parse(readFileSync(pub(site, "agent-manifest.json"), "utf8"));
    const config = JSON.parse(readFileSync(pub(site, `${s.network}.network.json`), "utf8"));
    config.tools[0].tools = [...config.tools[0].tools, "no_such_agent"];
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(String(url));
      const u = new URL(String(url));
      if (u.pathname === "/agent-manifest.json") return Response.json(manifest);
      if (u.pathname === `/${s.network}.network.json`) return Response.json(config);
      if (u.pathname === "/links.json") return Response.json({ version: 1, networks: {} });
      return new Response("not found", { status: 404 });
    };
    const engine = new Engine({ originUrl: s.origin });
    await assert.rejects(engine.loadTop(), /failed validation: .*no_such_agent/);
    assert.ok(!calls.some((u) => u.includes("/chat/completions")), "a model call was made");
  });
}

// MVP §6 check 7, the last two cases: a composition cycle and an over-budget request each stop
// with a visible error. Plus §3.2: only the exactly named peer network may run.
const { dispatchToolCall } = await load("runner.js");
const PEER = { url: "https://mendwell-agentic.vercel.app/repair_service", key: "https://mendwell-agentic.vercel.app::repair_service", label: "Mendwell Repair" };

function servePeer() {
  const calls = [];
  const manifest = JSON.parse(readFileSync(pub("mendwell", "agent-manifest.json"), "utf8"));
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (new URL(String(url)).pathname === "/agent-manifest.json") return Response.json(manifest);
    return new Response("not found", { status: 404 });
  };
  return calls;
}

function voltEngine() {
  const engine = new Engine({ originUrl: SITES.voltparts.origin });
  engine.top = { base: SITES.voltparts.origin, manifest: JSON.parse(readFileSync(pub("voltparts", "agent-manifest.json"), "utf8")) };
  return engine;
}

function composition(overrides = {}) {
  return { remoteCalls: 0, peerCalls: new Map(), maxRemoteCalls: 4, maxCallsPerPeer: 1, agentCalls: 0, maxAgentCalls: 24, deadline: Date.now() + 90000, ...overrides };
}

test("a composition cycle is stopped with a visible message and contacts no one", async () => {
  const calls = servePeer();
  const engine = voltEngine();
  await assert.rejects(engine.resolveRemote(PEER.url, [PEER.key]), (e) => e.code === "COMPOSITION_CYCLE");
  const ctx = { trace: new TraceBus(), baseOrigin: SITES.voltparts.origin + "/", displayOrigin: "voltparts-agentic.vercel.app", composition: composition(), requestConsent: async () => "allow", resolveRemote: (ref, chain, span) => engine.resolveRemote(ref, chain, span) };
  const result = await dispatchToolCall(ctx, { kind: "remote", url: PEER.url, label: PEER.label }, { request: "Battery price?" }, null, [PEER.key]);
  assert.match(String(result), /^Skipped Mendwell Repair: that network is already in this request's call chain/);
  assert.deepEqual(calls, [], "a cycle contacted the peer");
});

test("an over-budget request (a 25th agent call) is stopped with a visible message", async () => {
  const context = await siteContext("voltparts", async () => true);
  const model = new ScriptedModel([{ tool: "compatibility_analyst", arguments: { request: "Zorvane 7A battery?" } }, { text: "Done." }]);
  const ctx = { ...context(model), composition: composition({ agentCalls: 23 }) }; // the front agent takes the 24th
  await runAgent(ctx, ctx.frontMan, "Which battery fits?", null, []);
  const toolMessages = model.calls[1].messages.filter((m) => m.role === "tool").map((m) => String(m.content));
  assert.ok(toolMessages.some((c) => c.includes("Skipped compatibility_analyst: the per-query limit of 24 agent invocations was reached")), toolMessages.join(" | "));
});

test("only the exactly named peer network may run", async () => {
  servePeer();
  await assert.rejects(voltEngine().resolveRemote("https://mendwell-agentic.vercel.app/repair_servic", []), /No published network named 'repair_servic'/);
});
