import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const VOLT = "https://voltparts-agentic.vercel.app/parts_supply";
const FILE = "https://voltparts-agentic.vercel.app/.well-known/w3gent-verify.txt";
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [], edges: [] };
const body = (over = {}) => ({ networkUrl: VOLT, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot, ...over });
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// The verification file the "site" serves, or a function returning a Response.
function serve(fileOrFn) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (typeof fileOrFn === "function") return fileOrFn(url, init);
    if (fileOrFn === null) return new Response("nope", { status: 404 });
    return new Response(fileOrFn, { status: 200 });
  };
  return calls;
}

async function siteIn(e, secret = S1) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  return (await call(e, "POST", "/sites", { body: body(), secret })).json.site;
}

test("a code is issued once per site, for the site's own well-known file", async () => {
  const e = env();
  const s = await siteIn(e);
  const first = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
  assert.match(first.code, /^w3gent-verify=[0-9a-f]{32}$/);
  assert.equal(first.url, FILE);
  assert.equal(first.status, "pending");
  const again = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
  assert.equal(again.code, first.code);
  assert.deepEqual((await call(e, "GET", `/sites/${s.id}`)).json.verification.code, first.code);
});

test("a site under a path is verified at its own base", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const s = (await call(e, "POST", "/sites", { body: body({ networkUrl: "https://x.github.io/site/net" }) })).json.site;
  assert.equal((await call(e, "POST", `/sites/${s.id}/verify`)).json.verification.url, "https://x.github.io/site/.well-known/w3gent-verify.txt");
});

test("the code verifies only when published", async () => {
  const e = env();
  const s = await siteIn(e);
  const { code } = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
  serve(null);
  const absent = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
  assert.equal(absent.status, "pending");
  assert.equal(absent.lastReason, "not_found");
  assert.ok(absent.checkedAt);
  const calls = serve(`other-tool=123\n  ${code}  \n`);
  const found = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
  assert.equal(found.status, "verified");
  assert.ok(found.verifiedAt);
  assert.equal(calls[0].url, FILE);
  assert.equal(calls[0].init.redirect, "manual");
  const activity = (await call(e, "GET", "/activity")).json.items.map((i) => i.kind);
  assert.ok(activity.includes("site.verified"));
  serve("removed\n");
  const gone = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
  assert.equal(gone.status, "pending", "removing the code un-verifies the site");
  assert.equal(gone.lastReason, "code_not_found");
  assert.equal(gone.verifiedAt, null);
});

test("another workspace's code does not verify this one", async () => {
  const e = env();
  const a = await siteIn(e, S1);
  const b = await siteIn(e, S2);
  const codeA = (await call(e, "POST", `/sites/${a.id}/verify`)).json.verification.code;
  const codeB = (await call(e, "POST", `/sites/${b.id}/verify`, { secret: S2 })).json.verification.code;
  assert.notEqual(codeA, codeB);
  serve(codeA + "\n");
  assert.equal((await call(e, "POST", `/sites/${b.id}/verify/check`, { secret: S2 })).json.verification.status, "pending");
  assert.equal((await call(e, "POST", `/sites/${a.id}/verify/check`)).json.verification.status, "verified");
  assert.equal((await call(e, "POST", `/sites/${a.id}/verify`, { secret: S2 })).status, 404, "a workspace can't touch another's site");
});

test("a redirecting verification file stays pending", async () => {
  const e = env();
  const s = await siteIn(e);
  const { code } = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
  serve(() => new Response(code, { status: 301, headers: { location: "https://elsewhere.example/" } }));
  const v = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
  assert.equal(v.status, "pending");
  assert.equal(v.lastReason, "redirects");
});

test("checks are limited per day", async () => {
  const e = env({ WS_VERIFY_CHECKS_DAY: "1" });
  const s = await siteIn(e);
  await call(e, "POST", `/sites/${s.id}/verify`);
  serve(null);
  assert.equal((await call(e, "POST", `/sites/${s.id}/verify/check`)).status, 200);
  const second = await call(e, "POST", `/sites/${s.id}/verify/check`);
  assert.equal(second.status, 429);
  assert.equal(second.json.reason, "rate_limited");
});

test("checking before a code was issued is refused", async () => {
  const e = env();
  const s = await siteIn(e);
  const r = await call(e, "POST", `/sites/${s.id}/verify/check`);
  assert.equal(r.status, 409);
  assert.equal(r.json.reason, "no_code");
});

test("loopback http is checked only when VERIFY_ALLOW_LOOPBACK is 1", async () => {
  const net = "http://127.0.0.1:8801/fixture_verified";
  for (const [flag, expected] of [[undefined, "unsafe_url"], ["1", "verified"]]) {
    const e = env(flag ? { VERIFY_ALLOW_LOOPBACK: flag } : {});
    await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
    const s = (await call(e, "POST", "/sites", { body: body({ networkUrl: net }) })).json.site;
    const { code } = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
    serve(code);
    const v = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
    assert.equal(v.status === "verified" ? "verified" : v.lastReason, expected);
  }
});

test("removing the site or forgetting the workspace deletes its verification", async () => {
  const e = env();
  const s = await siteIn(e);
  await call(e, "POST", `/sites/${s.id}/verify`);
  await call(e, "DELETE", `/sites/${s.id}`);
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM site_verifications").get().n), 0);
  const t = await siteIn(e);
  await call(e, "POST", `/sites/${t.id}/verify`);
  await call(e, "POST", "/workspace/forget");
  assert.equal(Number(e.DB.raw.prepare("SELECT COUNT(*) AS n FROM site_verifications").get().n), 0);
});

// Deferred Plan 2 minor #8: an import that loses a race to a concurrent import of the same site
// (its existence check saw nothing, but the other request inserted first) still succeeds.
test("an import that loses the race to a concurrent import still succeeds", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const first = (await call(e, "POST", "/sites", { body: body() })).json.site;
  const prepare = e.DB.prepare.bind(e.DB);
  e.DB.prepare = (sql) => {
    const st = prepare(sql);
    if (/^SELECT id, network_hash FROM sites/.test(sql)) {
      const bind = st.bind.bind(st);
      st.bind = (...a) => Object.assign(bind(...a), { first: async () => null });
    }
    return st;
  };
  const late = await call(e, "POST", "/sites", { body: body({ networkHash: "c".repeat(64) }) });
  assert.equal(late.status, 200);
  assert.equal(late.json.site.id, first.id);
  assert.equal(late.json.site.networkHash, "c".repeat(64));
  e.DB.prepare = prepare;
  assert.equal((await call(e, "GET", "/sites")).json.sites.length, 1);
});

// Plan 3 minor, folded into Plan 4: a brief outage doesn't un-verify a site.
test("a transient check error keeps a verified site verified", async () => {
  const e = env();
  const s = await siteIn(e);
  const { code } = (await call(e, "POST", `/sites/${s.id}/verify`)).json.verification;
  serve(code);
  assert.equal((await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification.status, "verified");
  serve(() => {
    throw new TypeError("network down");
  });
  const v = (await call(e, "POST", `/sites/${s.id}/verify/check`)).json.verification;
  assert.equal(v.status, "verified");
  assert.ok(v.verifiedAt);
  assert.equal(v.lastReason, "unreachable");
});
