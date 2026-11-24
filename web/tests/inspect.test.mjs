import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { haveOffline, buildTemp, skipReason } from "./build-helper.mjs";
import { parseSiteInput } from "../src/lib/agentic/url.js";
import { inspectSite } from "../src/lib/agentic/inspect.js";
import { buildSnapshot } from "../src/lib/agentic/snapshot.js";

const skip = skipReason(haveOffline);
const fixture = (f) => readFileSync(new URL("./fixtures/voltparts/" + f, import.meta.url), "utf8");
const VOLT_MANIFEST = fixture("agent-manifest.json");
const VOLT_NETWORK = fixture("parts_supply.network.json");
const VOLT = "https://voltparts-agentic.vercel.app";
let runtime;

before(async () => {
  if (skip) return;
  const dir = await buildTemp();
  const load = (f) => import(pathToFileURL(join(dir, "public", "runtime", f)).href);
  const [hocon, kernel] = await Promise.all([load("hocon.js"), load("kernel.js")]);
  runtime = { parseHocon: hocon.parseHocon, AgentNetwork: kernel.AgentNetwork, validateNetwork: kernel.validateNetwork };
});

// A fake web: URL → { status, body, url? } or a function throwing; records every request.
function web(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (!r) return new Response("not found", { status: 404 });
    if (typeof r === "function") return r(init);
    const res = new Response(r.body, { status: r.status ?? 200 });
    Object.defineProperty(res, "url", { value: r.url ?? String(url) });
    return res;
  };
  return { calls, fetchImpl };
}
const voltWeb = (manifest = VOLT_MANIFEST) =>
  web({ [VOLT + "/agent-manifest.json"]: { body: manifest }, [VOLT + "/parts_supply.network.json"]: { body: VOLT_NETWORK } });

test("bare site URL offers its networks", { skip }, async () => {
  const p = parseSiteInput("https://voltparts-agentic.vercel.app");
  assert.equal(p.ok, true);
  assert.equal(p.networkName, null);
  assert.equal(p.base, VOLT);
  const one = await inspectSite({ base: p.base, networkName: null }, { ...voltWeb(), runtime });
  assert.equal(one.ok, true);
  assert.equal(one.networkName, "parts_supply");
  assert.equal(one.networkUrl, VOLT + "/parts_supply");
  const two = JSON.parse(VOLT_MANIFEST);
  two.networks.push({ ...two.networks[0], name: "parts_facts" });
  const choice = await inspectSite({ base: p.base, networkName: null }, { ...voltWeb(JSON.stringify(two)), runtime });
  assert.equal(choice.ok, false);
  assert.equal(choice.reason, "network_choice");
  assert.deepEqual(choice.networks, ["parts_supply", "parts_facts"]);
});

test("http is refused except loopback", () => {
  assert.deepEqual(parseSiteInput("http://example.com/x"), { ok: false, reason: "https_required" });
  const local = parseSiteInput("http://127.0.0.1:8790/fixture_good");
  assert.equal(local.ok, true);
  assert.equal(local.networkName, "fixture_good");
  assert.equal(local.base, "http://127.0.0.1:8790");
  assert.equal(parseSiteInput("not a url").reason, "invalid_url");
  assert.equal(parseSiteInput("https://x.example/parts.network.json").reason, "invalid_url");
});

test("each failure has its own reason", { skip }, async () => {
  const base = { base: VOLT, networkName: "parts_supply" };
  const cors = await inspectSite(base, { fetchImpl: async () => { throw new TypeError("Failed to fetch"); }, runtime });
  assert.equal(cors.reason, "blocked_by_cors");
  assert.equal((await inspectSite(base, { ...web({}), runtime })).reason, "manifest_not_found");
  assert.equal((await inspectSite(base, { ...voltWeb("{}"), runtime })).reason, "manifest_invalid");
  assert.equal((await inspectSite(base, { ...voltWeb("not json"), runtime })).reason, "manifest_invalid");
  const near = await inspectSite({ base: VOLT, networkName: "parts_suply" }, { ...voltWeb(), runtime });
  assert.equal(near.reason, "network_not_found");
  assert.deepEqual(near.networks, ["parts_supply"]);
  const broken = JSON.parse(VOLT_NETWORK);
  broken.tools[0].tools.push("missing_agent");
  const bad = web({ [VOLT + "/agent-manifest.json"]: { body: VOLT_MANIFEST }, [VOLT + "/parts_supply.network.json"]: { body: JSON.stringify(broken) } });
  const invalid = await inspectSite(base, { ...bad, runtime });
  assert.equal(invalid.reason, "network_invalid");
  assert.match(invalid.detail, /missing_agent/);
  const slow = await inspectSite(base, { fetchImpl: (url, init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))), runtime, timeoutMs: 50 });
  assert.equal(slow.reason, "timeout");
});

test("redirect to another origin is refused", { skip }, async () => {
  const w = web({ [VOLT + "/agent-manifest.json"]: { body: VOLT_MANIFEST, url: "https://evil.example/agent-manifest.json" } });
  const r = await inspectSite({ base: VOLT, networkName: "parts_supply" }, { ...w, runtime });
  assert.equal(r.reason, "policy_refused");
  assert.match(r.detail, /redirected to https:\/\/evil\.example/);
});

test("oversized files are refused", { skip }, async () => {
  const huge = JSON.stringify({ networks: [{ name: "x", front_man: "a", hocon: "./x.network.json" }], pad: "x".repeat(600 * 1024) });
  const r = await inspectSite({ base: VOLT, networkName: "x" }, { ...voltWeb(huge), runtime });
  assert.equal(r.reason, "manifest_invalid");
  assert.match(r.detail, /too large/);
});

test("fetches omit credentials", { skip }, async () => {
  const w = voltWeb();
  await inspectSite({ base: VOLT, networkName: "parts_supply" }, { ...w, runtime });
  assert.equal(w.calls.length, 2);
  for (const c of w.calls) {
    assert.equal(c.init.credentials, "omit");
    assert.equal(c.init.cache, "no-store");
  }
});

test("snapshot is built from declared data only", { skip }, async () => {
  const r = await inspectSite({ base: VOLT, networkName: "parts_supply" }, { ...voltWeb(), runtime });
  assert.equal(r.ok, true);
  assert.match(r.manifestHash, /^[0-9a-f]{64}$/);
  assert.match(r.networkHash, /^[0-9a-f]{64}$/);
  const s = r.snapshot;
  assert.deepEqual(s.agents.map((a) => a.name), ["parts_assistant", "compatibility_analyst"]);
  assert.equal(s.frontMan, "parts_assistant");
  assert.ok(s.edges.some((e) => e.from === "parts_assistant" && e.to === "compatibility_analyst" && e.kind === "agent"));
  assert.ok(s.edges.some((e) => e.to === "https://mendwell-agentic.vercel.app/repair_service" && e.kind === "peer"));
  for (const a of ["get_parts_catalog", "find_compatible_parts", "get_part_availability", "reserve_part", "get_booking_dates"]) {
    assert.ok(s.edges.some((e) => e.from === "parts_assistant" && e.to === "website_" + a && e.kind === "action"), a);
  }
  assert.equal(s.bridge, true);
  assert.deepEqual(s.peers, ["https://mendwell-agentic.vercel.app/repair_service"]);
  assert.deepEqual(buildSnapshot(JSON.parse(VOLT_MANIFEST), JSON.parse(VOLT_NETWORK)), s);
});

test("a site hosted under a path keeps its path as the base", () => {
  const p = parseSiteInput("https://sainath998.github.io/plainly-agent/");
  assert.equal(p.ok, true);
  assert.equal(p.base, "https://sainath998.github.io/plainly-agent");
  assert.equal(p.networkName, null);
  const deep = parseSiteInput("https://x.github.io/a/b");
  assert.equal(deep.base, "https://x.github.io/a");
  assert.equal(deep.networkName, "b");
});

test("a redirect is refused without following it", { skip }, async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(init);
    const r = new Response(null, { status: 200 });
    Object.defineProperty(r, "type", { value: "opaqueredirect" });
    Object.defineProperty(r, "status", { value: 0 });
    return r;
  };
  const r = await inspectSite({ base: VOLT, networkName: "parts_supply" }, { fetchImpl, runtime });
  assert.equal(r.reason, "policy_refused");
  assert.match(r.detail, /redirects/);
  assert.equal(calls[0].redirect, "manual");
});
