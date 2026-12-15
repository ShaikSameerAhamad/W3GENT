import { test, afterEach } from "node:test";
import { resetDiscoveryMemo } from "../src/discovery.js";
afterEach(() => resetDiscoveryMemo());
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { recheckListings } from "../src/listings.js";
import { DIRECTORY_URL } from "../src/discovery.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const fixture = (f) => readFileSync(new URL("../../web/tests/fixtures/voltparts/" + f, import.meta.url), "utf8");
const MANIFEST = fixture("agent-manifest.json");
const NETWORK = fixture("parts_supply.network.json");
const BASE = "https://voltparts-agentic.vercel.app";
const NET = BASE + "/parts_supply";
const VERIFY = BASE + "/.well-known/w3gent-verify.txt";
const NANDA = "https://api.nandaindex.org/api/v1/index?limit=500";
const CORS = { "access-control-allow-origin": "*" };
const DIRECTORY = [
  "| URL | Name | Description | Team | Agent |",
  "|---|---|---|---|---|",
  "| https://voltparts-agentic.vercel.app/ | VoltParts | Demo parts supplier | - | [network](https://voltparts-agentic.vercel.app/parts_supply.network.json) |",
  "| https://other.example/ | Other | Another site | - | [network](https://other.example/helper.network.json) |",
].join("\n");
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [], edges: [] };
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// The web as the Worker sees it. `state.code` is what the verification file holds (null = 404).
function serve(state) {
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === VERIFY) {
      if (state.verifyError) throw new TypeError("network down");
      return state.code === null ? new Response("no", { status: 404 }) : new Response(state.code, { status: 200 });
    }
    if (u === BASE + "/agent-manifest.json") return new Response(state.manifest ?? MANIFEST, { status: 200, headers: state.manifestHeaders ?? CORS });
    if (u === BASE + "/parts_supply.network.json") return new Response(NETWORK, { status: 200, headers: CORS });
    if (u === BASE + "/.well-known/w3gent.json") return state.decl ? new Response(JSON.stringify(state.decl), { status: 200 }) : new Response("no", { status: 404 });
    if (u === DIRECTORY_URL) return new Response(DIRECTORY, { status: 200 });
    if (u === NANDA) {
      if (state.nandaDown) return new Response("down", { status: 503 });
      return Response.json([{ identifier: "urn:air:voltparts-agentic.vercel.app:agent:x", extensions: { "org.projectnanda": { domain: "voltparts-agentic.vercel.app", domainVerified: true } } }]);
    }
    return new Response("not found", { status: 404 });
  };
}

async function verifiedSite(e, state, secret = S1, networkUrl = NET) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  const site = (await call(e, "POST", "/sites", { secret, body: { networkUrl, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
  const { code } = (await call(e, "POST", `/sites/${site.id}/verify`, { secret })).json.verification;
  state.code = (state.code ? state.code + "\n" : "") + code;
  assert.equal((await call(e, "POST", `/sites/${site.id}/verify/check`, { secret })).json.verification.status, "verified");
  return site;
}

test("listing needs a verified owner and a passing files check", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const plain = (await call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
  const no = await call(e, "POST", `/sites/${plain.id}/list`);
  assert.equal(no.status, 409);
  assert.equal(no.json.reason, "not_verified");
  const site = await verifiedSite(e, state);
  state.manifestHeaders = {};
  const bad = await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal(bad.status, 422);
  assert.equal(bad.json.reason, "files_check_failed");
  assert.equal(bad.json.checks.find((c) => c.id === "manifest_cors").status, "failed");
  state.manifestHeaders = CORS;
  const ok = await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.listing.status, "listed");
  assert.equal(ok.json.listing.checks.length, 9);
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.listing.status, "listed");
});

test("listing rechecks the code file, not only the stored status", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  state.code = null;
  const r = await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "not_verified");
});

test("the index merges the directory and listings, one entry per base and network", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  const r = await callWorker(worker, e, "GET", "/index");
  assert.equal(r.status, 200);
  const body = r.json;
  assert.equal(body.version, 1);
  assert.equal(body.license, "CC0-1.0");
  assert.equal(body.rules, "https://w3gent.vercel.app/app/docs#index-rules");
  const volt = body.entries.filter((x) => x.url === BASE);
  assert.equal(volt.length, 1, "directory + listing are one entry");
  assert.deepEqual(volt[0].sources, ["directory", "listed"]);
  assert.deepEqual(volt[0].networkUrls, [NET]);
  assert.equal(volt[0].ownerVerified, true);
  assert.equal(volt[0].filesCheck, "passed");
  assert.deepEqual(volt[0].nanda, { listed: true, domainVerified: true });
  const other = body.entries.find((x) => x.url === "https://other.example");
  assert.deepEqual(other.sources, ["directory"]);
  assert.deepEqual(other.networkUrls, ["https://other.example/helper"]);
  assert.equal(other.ownerVerified, false);
  assert.equal(other.filesCheck, null);
  assert.deepEqual(other.nanda, { listed: false, domainVerified: false });
});

test("a second network on the same base is its own entry", async () => {
  const e = env();
  const state = { code: null };
  const m = JSON.parse(MANIFEST);
  m.networks.push({ ...m.networks[0], name: "parts_facts" });
  state.manifest = JSON.stringify(m);
  serve(state);
  const a = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${a.id}/list`);
  const b = (await call(e, "POST", "/sites", { body: { networkUrl: BASE + "/parts_facts", source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
  const { code } = (await call(e, "POST", `/sites/${b.id}/verify`)).json.verification;
  state.code += "\n" + code;
  await call(e, "POST", `/sites/${b.id}/verify/check`);
  assert.equal((await call(e, "POST", `/sites/${b.id}/list`)).status, 200);
  const volt = (await callWorker(worker, e, "GET", "/index")).json.entries.filter((x) => x.url === BASE);
  assert.deepEqual(volt.map((x) => x.networkUrls[0]).sort(), [BASE + "/parts_facts", NET]);
});

test("the index holds no workspace data", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  const body = (await callWorker(worker, e, "GET", "/index")).json;
  const keys = [];
  const walk = (v) => {
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) keys.push(k), walk(x);
  };
  walk(body);
  for (const k of keys) assert.ok(!/workspace|code|secret|^owner_|^owner$|^id$|Id$/.test(k), "unexpected key " + k);
  assert.ok(!JSON.stringify(body).includes("w3gent-verify="));
});

test("NANDA is a flag, and its outage is reported", async () => {
  const e = env();
  serve({ code: null, nandaDown: true });
  const body = (await callWorker(worker, e, "GET", "/index")).json;
  assert.equal(body.nandaUnavailable, true);
  assert.ok(body.entries.every((x) => x.nanda.listed === false));
});

test("the recheck hides a listing whose code is gone, and tolerates one transient failure", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  const later = (h) => new Date(Date.now() + h * 3600000).toISOString();
  state.verifyError = true;
  await recheckListings(e.DB, e, later(24), { limit: 50 });
  let row = e.DB.raw.prepare("SELECT status, failures FROM listings").get();
  assert.deepEqual({ ...row }, { status: "listed", failures: 1 });
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.verification.status, "verified", "a transient error keeps the site verified");
  await recheckListings(e.DB, e, later(48), { limit: 50 });
  row = e.DB.raw.prepare("SELECT status, failures FROM listings").get();
  assert.equal(row.status, "hidden");
  state.verifyError = false;
  await recheckListings(e.DB, e, later(72), { limit: 50 });
  assert.equal(e.DB.raw.prepare("SELECT status FROM listings").get().status, "listed", "a listing that passes again comes back");
  state.code = null;
  await recheckListings(e.DB, e, later(96), { limit: 50 });
  assert.equal(e.DB.raw.prepare("SELECT status FROM listings").get().status, "hidden", "a removed code hides it at once");
  assert.equal((await callWorker(worker, e, "GET", "/index")).json.entries.filter((x) => x.sources.includes("listed")).length, 0);
});

test("the owner can unlist; removing the site or forgetting the workspace unlists", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  let site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal((await call(e, "DELETE", `/sites/${site.id}/list`)).status, 200);
  assert.equal((await call(e, "DELETE", `/sites/${site.id}/list`)).status, 404);
  await call(e, "POST", `/sites/${site.id}/list`);
  await call(e, "DELETE", `/sites/${site.id}`);
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM listings").get().n), 0);
  site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  await call(e, "POST", "/workspace/forget");
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM listings").get().n), 0);
});

test("another verified workspace takes over the listing; the first can no longer unlist it", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const a = await verifiedSite(e, state, S1);
  await call(e, "POST", `/sites/${a.id}/list`);
  const b = await verifiedSite(e, state, S2);
  assert.equal((await call(e, "POST", `/sites/${b.id}/list`, { secret: S2 })).status, 200);
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM listings").get().n), 1);
  assert.equal((await call(e, "DELETE", `/sites/${a.id}/list`)).status, 404);
});

test("listing writes are limited per day", async () => {
  const e = env({ WS_LISTING_WRITES_DAY: "1" });
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  assert.equal((await call(e, "POST", `/sites/${site.id}/list`)).status, 200);
  const r = await call(e, "POST", `/sites/${site.id}/list`);
  assert.equal(r.status, 429);
  assert.equal(r.json.reason, "rate_limited");
});

// Plan 4 minor, folded into Plan 6 Task 4: hidden listings whose proof is gone don't stay forever.
test("a hidden listing whose proof is gone is deleted after 30 days", async () => {
  const { expireHiddenListings } = await import("../src/listings.js");
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  const later = (d) => new Date(Date.now() + d * 86400000).toISOString();
  state.code = null;
  await recheckListings(e.DB, e, later(1), { limit: 50 });
  assert.equal(e.DB.raw.prepare("SELECT status FROM listings").get().status, "hidden");
  assert.ok(e.DB.raw.prepare("SELECT hidden_at FROM listings").get().hidden_at);
  await recheckListings(e.DB, e, later(20), { limit: 50 });
  assert.equal(await expireHiddenListings(e.DB, later(20)), 0, "hidden for 19 days: kept, so its owner can fix it");
  assert.equal(await expireHiddenListings(e.DB, later(32)), 1);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM listings").get().n, 0);
});

const VOLT_DECL = JSON.parse(readFileSync(new URL("../../community/examples/voltparts.w3gent.json", import.meta.url), "utf8"));
const listedRow = (e) => e.DB.raw.prepare("SELECT category, capabilities FROM listings").get();

test("a listing stores capability tags from the site's own declaration, refreshed by the recheck", async () => {
  const e = env();
  const state = { code: null };
  serve(state);
  const site = await verifiedSite(e, state);
  await call(e, "POST", `/sites/${site.id}/list`);
  assert.deepEqual(JSON.parse(listedRow(e).capabilities), [], "no declaration, no tags");
  state.decl = VOLT_DECL;
  const later = (h) => new Date(Date.now() + h * 3600000).toISOString();
  await recheckListings(e.DB, e, later(24), { limit: 50 });
  assert.deepEqual(JSON.parse(listedRow(e).capabilities), ["Live part availability", "Reserve part"]);
  state.decl = null;
  await recheckListings(e.DB, e, later(48), { limit: 50 });
  assert.deepEqual(JSON.parse(listedRow(e).capabilities), ["Live part availability", "Reserve part"], "a missing declaration keeps the last tags");
  const idx = (await callWorker(worker, e, "GET", "/index")).json.entries;
  assert.deepEqual(idx.find((x) => x.url === BASE).capabilities, ["Live part availability", "Reserve part"]);
  assert.equal(idx.find((x) => x.url === BASE).category, null);
  const other = idx.find((x) => x.url === "https://other.example");
  assert.equal(other.category, null);
  assert.deepEqual(other.capabilities, []);
});

test("the owner sets a category from the fixed list", async () => {
  const e = env();
  const state = { code: null, decl: VOLT_DECL };
  serve(state);
  const site = await verifiedSite(e, state);
  assert.equal((await call(e, "PUT", `/sites/${site.id}/list/category`, { body: { category: "Shopping" } })).status, 404, "not listed yet");
  const listed = await call(e, "POST", `/sites/${site.id}/list`);
  assert.deepEqual(JSON.parse(listedRow(e).capabilities), ["Live part availability", "Reserve part"]);
  assert.equal(listed.json.listing.category, null);
  const bad = await call(e, "PUT", `/sites/${site.id}/list/category`, { body: { category: "Food" } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.reason, "bad_category");
  const ok = await call(e, "PUT", `/sites/${site.id}/list/category`, { body: { category: "Shopping" } });
  assert.deepEqual(ok.json, { ok: true, category: "Shopping" });
  assert.equal((await callWorker(worker, e, "GET", "/index")).json.entries.find((x) => x.url === BASE).category, "Shopping");
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.listing.category, "Shopping");
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "PUT", `/sites/${site.id}/list/category`, { secret: S2, body: { category: "Legal" } })).status, 404, "another workspace can't");
  assert.equal((await call(e, "PUT", `/sites/${site.id}/list/category`, { body: { category: null } })).json.category, null, "clearing is allowed");
});
