import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSiteFiles, CHECK_IDS } from "../src/site-check.js";

const fixture = (f) => readFileSync(new URL("../../web/tests/fixtures/voltparts/" + f, import.meta.url), "utf8");
const MANIFEST = fixture("agent-manifest.json");
const NETWORK = fixture("parts_supply.network.json");
const BASE = "https://voltparts-agentic.vercel.app";
const CORS = { "access-control-allow-origin": "*" };

// A fake web: URL → { body, status?, headers? } or a function; records each request.
function web(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = routes[String(url)];
    if (!r) return new Response("not found", { status: 404, headers: CORS });
    if (typeof r === "function") return r(init);
    return new Response(r.body, { status: r.status ?? 200, headers: r.headers ?? CORS });
  };
  return { calls, fetchImpl };
}
const volt = (over = {}) => web({ [BASE + "/agent-manifest.json"]: { body: MANIFEST }, [BASE + "/parts_supply.network.json"]: { body: NETWORK }, ...over });
const status = (r) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));

test("a conforming site passes every check, in order", async () => {
  const r = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt().fetchImpl });
  assert.equal(r.ok, true);
  assert.deepEqual(r.checks.map((c) => c.id), CHECK_IDS);
  assert.deepEqual(CHECK_IDS, ["https", "manifest_found", "manifest_cors", "manifest_valid", "network_found", "network_cors", "network_valid", "front_agent", "two_agents"]);
  assert.ok(r.checks.every((c) => c.status === "passed"));
  assert.equal(r.networkUrl, BASE + "/parts_supply");
  assert.equal(r.manifest.brand, JSON.parse(MANIFEST).brand);
});

test("missing CORS fails manifest_cors and nothing after it is checked", async () => {
  const r = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/agent-manifest.json"]: { body: MANIFEST, headers: {} } }).fetchImpl });
  assert.equal(r.ok, false);
  assert.equal(status(r).manifest_cors, "failed");
  assert.equal(r.checks.find((c) => c.id === "manifest_valid").detail, "not checked");
});

test("a redirecting manifest fails manifest_found with 'it redirects'", async () => {
  const w = volt({ [BASE + "/agent-manifest.json"]: () => new Response(null, { status: 302, headers: { location: "https://elsewhere.example/" } }) });
  const r = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: w.fetchImpl });
  assert.equal(status(r).manifest_found, "failed");
  assert.match(r.checks.find((c) => c.id === "manifest_found").detail, /it redirects/);
});

test("an unknown network name fails manifest_valid (exact match only)", async () => {
  const r = await checkSiteFiles(BASE, "parts_suppl", { fetchImpl: volt().fetchImpl });
  assert.equal(status(r).manifest_valid, "failed");
});

test("a HOCON network file fails network_valid with the HOCON detail", async () => {
  const m = JSON.parse(MANIFEST);
  m.networks[0].hocon = "./parts_supply.hocon";
  const r = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/agent-manifest.json"]: { body: JSON.stringify(m) }, [BASE + "/parts_supply.hocon"]: { body: "tools: []" } }).fetchImpl });
  assert.equal(status(r).network_valid, "failed");
  assert.equal(r.checks.find((c) => c.id === "network_valid").detail, "HOCON can't be checked on the server; publish the resolved JSON");
});

test("a one-agent network fails two_agents; a missing front agent fails front_agent", async () => {
  const net = JSON.parse(NETWORK);
  const one = { ...net, tools: net.tools.filter((t) => t.name === "parts_assistant") };
  assert.equal(status(await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/parts_supply.network.json"]: { body: JSON.stringify(one) } }).fetchImpl })).two_agents, "failed");
  const noFront = { ...net, tools: net.tools.filter((t) => t.name !== "parts_assistant") };
  assert.equal(status(await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/parts_supply.network.json"]: { body: JSON.stringify(noFront) } }).fetchImpl })).front_agent, "failed");
});

test("a network file on another origin needs its own CORS and is still checked", async () => {
  const m = JSON.parse(MANIFEST);
  m.networks[0].hocon = "https://cdn.example/n.network.json";
  const ok = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/agent-manifest.json"]: { body: JSON.stringify(m) }, "https://cdn.example/n.network.json": { body: NETWORK } }).fetchImpl });
  assert.equal(ok.ok, true);
  const noCors = await checkSiteFiles(BASE, "parts_supply", { fetchImpl: volt({ [BASE + "/agent-manifest.json"]: { body: JSON.stringify(m) }, "https://cdn.example/n.network.json": { body: NETWORK, headers: {} } }).fetchImpl });
  assert.equal(status(noCors).network_cors, "failed");
});

test("requests send W3GENT's origin and no cookies; http needs the loopback flag", async () => {
  const w = volt();
  await checkSiteFiles(BASE, "parts_supply", { fetchImpl: w.fetchImpl });
  for (const c of w.calls) {
    assert.equal(c.init.headers.origin, "https://w3gent.vercel.app");
    assert.equal(c.init.headers.cookie, undefined);
  }
  const http = await checkSiteFiles("http://127.0.0.1:8801", "x", { fetchImpl: volt().fetchImpl });
  assert.equal(status(http).https, "failed");
});
