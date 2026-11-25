// Plan 4 final-review fixes; each test failed before its fix.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { recheckListings, indexRoute, resetIndexMemo } from "../src/listings.js";
import { safeFetchText } from "../src/safe-fetch.js";
import { DIRECTORY_URL, NANDA_INDEX_URL } from "../src/discovery.js";
import { env, callWorker, S1 } from "./helpers.mjs";

const fixture = (f) => readFileSync(new URL("../../web/tests/fixtures/voltparts/" + f, import.meta.url), "utf8");
const MANIFEST = fixture("agent-manifest.json");
const NETWORK = fixture("parts_supply.network.json");
const BASE = "https://voltparts-agentic.vercel.app";
const NET = BASE + "/parts_supply";
const VERIFY = BASE + "/.well-known/w3gent-verify.txt";
const CORS = { "access-control-allow-origin": "*" };
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [], edges: [] };
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  resetIndexMemo();
});

// state.verify: a function returning the verification-file Response (or throwing).
function serve(state) {
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    state.calls = (state.calls || 0) + 1;
    if (state.throwAll) throw state.throwAll;
    if (u === VERIFY) return state.verify();
    if (u === BASE + "/agent-manifest.json") return new Response(MANIFEST, { status: 200, headers: CORS });
    if (u === BASE + "/parts_supply.network.json") return new Response(NETWORK, { status: 200, headers: CORS });
    if (u === DIRECTORY_URL) return state.directory ? state.directory(init) : new Response("| URL | Name |\n|---|---|\n", { status: 200 });
    if (u === NANDA_INDEX_URL) return state.nanda ? state.nanda(init) : Response.json([]);
    return new Response("not found", { status: 404 });
  };
}

async function listed(e, state) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const site = (await call(e, "POST", "/sites", { body: { networkUrl: NET, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot } })).json.site;
  const { code } = (await call(e, "POST", `/sites/${site.id}/verify`)).json.verification;
  state.verify = () => new Response(code, { status: 200 });
  await call(e, "POST", `/sites/${site.id}/verify/check`);
  assert.equal((await call(e, "POST", `/sites/${site.id}/list`)).status, 200);
  return { site, code };
}
const later = (h) => new Date(Date.now() + h * 3600000).toISOString();

// Important #1: the cron stays inside the Workers subrequest budget and never blames a site for it.
test("the recheck stops at a subrequest-limit error without counting it against the site", async () => {
  const e = env();
  const state = {};
  serve(state);
  await listed(e, state);
  state.throwAll = new Error("Too many subrequests.");
  await recheckListings(e.DB, e, later(24));
  const row = e.DB.raw.prepare("SELECT status, failures FROM listings").get();
  assert.deepEqual({ ...row }, { status: "listed", failures: 0 });
});

test("the recheck batch size defaults to what a free Worker invocation allows, and is configurable", async () => {
  const e = env();
  for (let i = 0; i < 9; i++) {
    e.DB.raw
      .prepare("INSERT INTO listings(id, base, network_name, network_url, origin, name, description, owner_workspace_id, status, verified_at, checked_at, files_check, failures, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,0,?)")
      .run("lst_" + i, "https://s" + i + ".example", "n", "https://s" + i + ".example/n", "https://s" + i + ".example", "S", "", "ws_x", "listed", "2026-11-24T00:00:00.000Z", "2026-11-24T00:00:0" + i + ".000Z", "[]", "2026-11-24T00:00:00.000Z");
  }
  serve({ verify: () => new Response("x", { status: 404 }) });
  assert.equal(await recheckListings(e.DB, e, later(24)), 6);
  assert.equal(await recheckListings(e.DB, { ...e, RECHECK_LIMIT: "2" }, later(48)), 2);
});

test("a row that throws is logged and the run stops cleanly", async () => {
  const e = env();
  const state = {};
  serve(state);
  await listed(e, state);
  const prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = (sql) => {
    if (/^UPDATE listings/.test(sql)) throw new Error("D1 limit");
    return prepare(sql);
  };
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  try {
    await assert.doesNotReject(recheckListings(e.DB, e, later(24)));
  } finally {
    console.error = orig;
  }
  assert.ok(errors.some((m) => /recheck/.test(m)));
});

// Important #2: only real outages keep a site verified, and only for a while.
test("a 403, 410 or oversized code file means the proof is gone", async () => {
  for (const res of [() => new Response("forbidden", { status: 403 }), () => new Response("gone", { status: 410 }), () => new Response("x".repeat(5000), { status: 200 })]) {
    const e = env();
    const state = {};
    serve(state);
    const { site } = await listed(e, state);
    state.verify = res;
    const v = (await call(e, "POST", `/sites/${site.id}/verify/check`)).json.verification;
    assert.equal(v.status, "pending", String(res().status));
  }
});

test("a 503 or a timeout keeps a site verified, but not beyond 7 days without finding the code", async () => {
  const e = env();
  const state = {};
  serve(state);
  const { site } = await listed(e, state);
  state.verify = () => new Response("busy", { status: 503 });
  assert.equal((await call(e, "POST", `/sites/${site.id}/verify/check`)).json.verification.status, "verified");
  const row = e.DB.raw.prepare("SELECT * FROM site_verifications").get();
  e.DB.raw.prepare("UPDATE site_verifications SET found_at=? WHERE site_id=?").run(new Date(Date.now() - 8 * 86400000).toISOString(), row.site_id);
  assert.equal((await call(e, "POST", `/sites/${site.id}/verify/check`)).json.verification.status, "pending", "an 8-day-old proof isn't kept on outages");
});

test("safeFetchText reports the HTTP status of an error", async () => {
  const r = await safeFetchText("https://site.example/x", { fetchImpl: async () => new Response("x", { status: 429 }) });
  assert.deepEqual(r, { ok: false, reason: "http_error", status: 429 });
});

// Important #3: the index answers fast when NANDA hangs, and reuses its sources between requests.
test("the index answers within the proxy timeout when NANDA hangs, and says NANDA is unavailable", async () => {
  const e = env();
  serve({ nanda: (init) => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))) });
  const started = Date.now();
  const body = await (await indexRoute(e.DB, { nandaTimeoutMs: 50 })).json();
  assert.ok(Date.now() - started < 2000);
  assert.equal(body.nandaUnavailable, true);
});

test("a NANDA response that isn't a list counts as unavailable", async () => {
  const e = env();
  serve({ nanda: () => Response.json({ items: [] }) });
  assert.equal((await (await indexRoute(e.DB)).json()).nandaUnavailable, true);
});

test("the directory and NANDA are fetched once per hour, not once per request", async () => {
  const e = env();
  const state = {};
  serve(state);
  await indexRoute(e.DB);
  const after = state.calls;
  await indexRoute(e.DB);
  await indexRoute(e.DB);
  assert.equal(state.calls, after, "no new upstream fetches");
});
