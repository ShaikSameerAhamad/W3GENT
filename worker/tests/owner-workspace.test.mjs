// O1 Task 1: server file checks per added site, "verified" on the site list, and public dashboard links.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const fixture = (f) => readFileSync(new URL("../../web/tests/fixtures/voltparts/" + f, import.meta.url), "utf8");
const MANIFEST = fixture("agent-manifest.json");
const NETWORK = fixture("parts_supply.network.json");
const BASE = "https://voltparts-agentic.vercel.app";
const NET = BASE + "/parts_supply";
const VERIFY = BASE + "/.well-known/w3gent-verify.txt";
const CORS = { "access-control-allow-origin": "*" };
const snapshot = { name: "parts_supply", description: "Phone parts with live stock.", frontMan: "parts_assistant", agents: [], edges: [] };
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function serve(state) {
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (state.down) throw new TypeError("network down");
    if (u === VERIFY) return state.code ? new Response(state.code, { status: 200 }) : new Response("no", { status: 404 });
    if (u === BASE + "/agent-manifest.json") return new Response(MANIFEST, { status: 200, headers: state.manifestHeaders ?? CORS });
    if (u === BASE + "/parts_supply.network.json") return new Response(NETWORK, { status: 200, headers: CORS });
    return new Response("not found", { status: 404 });
  };
}

async function addSite(e, secret = S1) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  return (await call(e, "POST", "/sites", { secret, body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
}
async function verify(e, state, site, secret = S1) {
  const { code } = (await call(e, "POST", `/sites/${site.id}/verify`, { secret })).json.verification;
  state.code = (state.code ? state.code + "\n" : "") + code;
  assert.equal((await call(e, "POST", `/sites/${site.id}/verify/check`, { secret })).json.verification.status, "verified");
}

test("a file check stores the checks on the site and returns them on GET /sites and GET /sites/:id", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  assert.equal(site.filesCheck, null);
  const r = await call(e, "POST", `/sites/${site.id}/file-check`);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.filesCheck.checks.length, 9);
  assert.ok(r.json.filesCheck.checks.every((c) => c.status === "passed"));
  assert.match(r.json.filesCheck.checkedAt, /^\d{4}-/);
  const list = (await call(e, "GET", "/sites")).json.sites;
  assert.deepEqual(list[0].filesCheck, r.json.filesCheck);
  const detail = (await call(e, "GET", `/sites/${site.id}`)).json.site;
  assert.deepEqual(detail.filesCheck, r.json.filesCheck);
});

test("a failing check is stored as failed with its detail", async () => {
  const state = { manifestHeaders: {} };
  serve(state);
  const e = env();
  const site = await addSite(e);
  const r = await call(e, "POST", `/sites/${site.id}/file-check`);
  assert.equal(r.status, 200);
  assert.equal(r.json.filesCheck.checks.find((c) => c.id === "manifest_cors").status, "failed");
});

test("file checks are limited per workspace per day", async () => {
  serve({});
  const e = env({ WS_FILE_CHECKS_DAY: "1" });
  const site = await addSite(e);
  assert.equal((await call(e, "POST", `/sites/${site.id}/file-check`)).status, 200);
  const again = await call(e, "POST", `/sites/${site.id}/file-check`);
  assert.equal(again.status, 429);
  assert.equal(again.json.reason, "rate_limited");
});

test("an unreachable site stores nothing and answers site_unreachable", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  const first = (await call(e, "POST", `/sites/${site.id}/file-check`)).json.filesCheck;
  state.down = true;
  const r = await call(e, "POST", `/sites/${site.id}/file-check`);
  assert.equal(r.status, 503);
  assert.equal(r.json.reason, "site_unreachable");
  assert.deepEqual((await call(e, "GET", `/sites/${site.id}`)).json.site.filesCheck, first);
});

test("another workspace's site is not_found for a file check", async () => {
  serve({});
  const e = env();
  const site = await addSite(e);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(e, "POST", `/sites/${site.id}/file-check`, { secret: S2 })).status, 404);
});

test("the site list says which sites this workspace verified", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  assert.equal((await call(e, "GET", "/sites")).json.sites[0].verified, false);
  await verify(e, state, site);
  assert.equal((await call(e, "GET", "/sites")).json.sites[0].verified, true);
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.site.verified, true);
});

test("a dashboard needs a verified site; creating twice replaces the token; turning it off ends it", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  const refused = await call(e, "POST", `/sites/${site.id}/dashboard`);
  assert.equal(refused.status, 403);
  assert.equal(refused.json.reason, "not_verified");
  await verify(e, state, site);
  const a = await call(e, "POST", `/sites/${site.id}/dashboard`);
  assert.equal(a.status, 200, a.text);
  assert.match(a.json.url, /^\/d\/[A-Za-z0-9_-]{43}$/);
  const detail = (await call(e, "GET", `/sites/${site.id}`)).json;
  assert.equal(detail.dashboard.on, true);
  const b = await call(e, "POST", `/sites/${site.id}/dashboard`);
  assert.notEqual(b.json.url, a.json.url);
  const oldToken = a.json.url.slice(3);
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/" + oldToken)).status, 404);
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/" + b.json.url.slice(3))).status, 200);
  assert.equal((await call(e, "DELETE", `/sites/${site.id}/dashboard`)).status, 200);
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/" + b.json.url.slice(3))).status, 404);
  assert.equal((await call(e, "GET", `/sites/${site.id}`)).json.dashboard, null);
});

test("the public dashboard answers health only, never workspace ids or the token hash", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  await call(e, "POST", `/sites/${site.id}/file-check`);
  const token = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url.slice(3);
  const r = await callWorker(worker, e, "GET", "/public/dashboards/" + token);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(Object.keys(r.json).sort(), ["analytics", "generatedAt", "health", "ok", "site"]); // O2 adds the analytics (owner design §9)
  assert.deepEqual(r.json.site, { name: "parts_supply", origin: BASE, description: "Phone parts with live stock." });
  assert.deepEqual(Object.keys(r.json.health).sort(), ["checkedAt", "checks", "listed", "verified"]);
  assert.equal(r.json.health.verified, true);
  assert.equal(r.json.health.listed, false);
  assert.equal(r.json.health.checks.length, 9);
  assert.equal(r.headers.get("cache-control"), "public, max-age=60");
  const row = await e.DB.prepare("SELECT workspace_id, token_hash FROM dashboard_tokens").first();
  assert.ok(!r.text.includes(row.workspace_id));
  assert.ok(!r.text.includes(row.token_hash));
  assert.ok(!r.text.includes(site.id));
});

test("a dashboard pauses when the verification no longer holds", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  const token = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url.slice(3);
  await e.DB.prepare("UPDATE site_verifications SET status='failed'").run();
  const r = await callWorker(worker, e, "GET", "/public/dashboards/" + token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true, paused: true });
});

test("an unknown token is not_found and reads are limited per IP", async () => {
  const e = env({ IP_DASHBOARD_READS_DAY: "1" });
  const t = "x".repeat(43);
  const a = await callWorker(worker, e, "GET", "/public/dashboards/" + t, { headers: { "x-client-ip": "1.2.3.4" } });
  assert.equal(a.status, 404);
  assert.equal(a.json.reason, "not_found");
  const b = await callWorker(worker, e, "GET", "/public/dashboards/" + t, { headers: { "x-client-ip": "1.2.3.4" } });
  assert.equal(b.status, 429);
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/short")).status, 404);
});

test("removing the site or forgetting the workspace deletes its tokens", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  await call(e, "POST", `/sites/${site.id}/dashboard`);
  await call(e, "DELETE", `/sites/${site.id}`);
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM dashboard_tokens").first()).n, 0);
  const again = await addSite(e);
  await verify(e, state, again);
  await call(e, "POST", `/sites/${again.id}/dashboard`);
  await call(e, "POST", "/workspace/forget");
  assert.equal((await e.DB.prepare("SELECT COUNT(*) AS n FROM dashboard_tokens").first()).n, 0);
});

// Final review: an unlisted site's proof is otherwise rechecked only when its owner checks again.
test("a public read re-checks an ownership proof older than a day and pauses when the file is gone", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  const token = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url.slice(3);
  const old = new Date(Date.now() - 2 * 86400000).toISOString();
  await e.DB.prepare("UPDATE site_verifications SET checked_at=?, found_at=?").bind(old, old).run();
  state.code = null;
  const r = await callWorker(worker, e, "GET", "/public/dashboards/" + token);
  assert.deepEqual(r.json, { ok: true, paused: true });
  assert.equal((await e.DB.prepare("SELECT status FROM site_verifications").first()).status, "pending");
});

test("a recent ownership proof isn't fetched again on a public read", async () => {
  const state = {};
  serve(state);
  const e = env();
  const site = await addSite(e);
  await verify(e, state, site);
  const token = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url.slice(3);
  let verifyFetches = 0;
  const inner = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === VERIFY) verifyFetches++;
    return inner(url, init);
  };
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/" + token)).json.health.verified, true);
  assert.equal(verifyFetches, 0);
});

test("the public dashboard names the site by its brand when the snapshot has one", async () => {
  const state = {};
  serve(state);
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const site = (await call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot: { ...snapshot, brand: "VoltParts Agent" } } })).json.site;
  assert.equal(site.snapshot.brand, "VoltParts Agent");
  await verify(e, state, site);
  const token = (await call(e, "POST", `/sites/${site.id}/dashboard`)).json.url.slice(3);
  assert.equal((await callWorker(worker, e, "GET", "/public/dashboards/" + token)).json.site.name, "VoltParts");
  const bad = await call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot: { ...snapshot, brand: 7 } } });
  assert.equal(bad.status, 400);
});
