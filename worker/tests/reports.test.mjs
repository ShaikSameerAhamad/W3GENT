import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";

const VOLT = "https://voltparts-agentic.vercel.app/parts_supply";
const snapshot = { name: "parts_supply", frontMan: "parts_assistant", agents: [{ name: "parts_assistant" }], edges: [] };
const body = { networkUrl: VOLT, source: "url", manifestHash: "a".repeat(64), networkHash: "b".repeat(64), snapshot };
const run = { outcome: "passed", steps: [{ kind: "agent", phase: "end", agent: "parts_assistant", ok: true }], startedAt: "2026-11-24T00:00:00.000Z", endedAt: "2026-11-24T00:00:01.000Z" };
const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const pub = (e, path) => callWorker(worker, e, "GET", path);

async function tested(e, secret = S1) {
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret });
  const site = (await call(e, "POST", "/sites", { body, secret })).json.site;
  const t = (await call(e, "POST", `/sites/${site.id}/tests`, { body: run, secret })).json.test;
  return { site, test: t };
}

const keysDeep = (v, out = []) => {
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) out.push(k), keysDeep(x, out);
  return out;
};

test("a shared report is readable without a workspace and holds no private data", async () => {
  const e = env();
  const { site, test: t } = await tested(e);
  await call(e, "POST", `/sites/${site.id}/verify`);
  const shared = await call(e, "POST", `/tests/${t.id}/share`);
  assert.equal(shared.status, 200);
  assert.match(shared.json.token, /^[A-Za-z0-9_-]{43}$/);
  const r = await pub(e, `/reports/${shared.json.token}`);
  assert.equal(r.status, 200);
  const rep = r.json.report;
  assert.equal(rep.networkUrl, VOLT);
  assert.equal(rep.networkName, "parts_supply");
  assert.equal(rep.origin, "https://voltparts-agentic.vercel.app");
  assert.deepEqual(rep.snapshot, snapshot);
  assert.deepEqual(rep.test, { outcome: "passed", reason: null, steps: run.steps, startedAt: run.startedAt, endedAt: run.endedAt });
  assert.deepEqual(rep.verification, { status: "pending", verifiedAt: null });
  for (const k of keysDeep(r.json)) assert.ok(!/^(workspace|workspaceId|workspace_id|code|id|siteId|secret|token)$/.test(k), "unexpected key " + k);
});

test("a share is per test, needs this workspace's test, and a new share replaces the old link", async () => {
  const e = env();
  const { test: t } = await tested(e);
  await tested(e, S2);
  assert.equal((await call(e, "POST", `/tests/${t.id}/share`, { secret: S2 })).status, 404);
  const one = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  const two = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  assert.notEqual(one, two);
  assert.equal((await pub(e, `/reports/${one}`)).status, 404);
  assert.equal((await pub(e, `/reports/${two}`)).status, 200);
});

test("stopping sharing, removing the site or forgetting the workspace makes the link 404", async () => {
  const e = env();
  let { site, test: t } = await tested(e);
  let token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  assert.equal((await call(e, "DELETE", `/tests/${t.id}/share`)).status, 200);
  assert.equal((await pub(e, `/reports/${token}`)).status, 404);
  token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  await call(e, "DELETE", `/sites/${site.id}`);
  const gone = await pub(e, `/reports/${token}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.json.reason, "not_found");
  ({ site, test: t } = await tested(e));
  token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  await call(e, "POST", "/workspace/forget");
  assert.equal((await pub(e, `/reports/${token}`)).status, 404);
});

test("a test dropped by the keep-latest rule takes its share with it", async () => {
  const e = env({ WS_TESTS_KEPT: "1" });
  const { site, test: t } = await tested(e);
  const token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  await call(e, "POST", `/sites/${site.id}/tests`, { body: { ...run, startedAt: "2026-11-24T01:00:00.000Z", endedAt: "2026-11-24T01:00:01.000Z" } });
  assert.equal((await pub(e, `/reports/${token}`)).status, 404);
});

test("only the token hash is stored", async () => {
  const e = env();
  const { test: t } = await tested(e);
  const token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  const rows = e.DB.raw.prepare("SELECT * FROM report_shares").all();
  assert.equal(rows.length, 1);
  assert.match(rows[0].token_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(rows).includes(token));
});

test("malformed tokens are 404 and reading needs the backend key", async () => {
  const e = env();
  assert.equal((await pub(e, "/reports/short")).status, 404);
  assert.equal((await callWorker(worker, e, "GET", "/reports/" + "x".repeat(43), { auth: null })).status, 403);
});

test("shares are limited per day", async () => {
  const e = env({ WS_SHARES_DAY: "1" });
  const { test: t } = await tested(e);
  assert.equal((await call(e, "POST", `/tests/${t.id}/share`)).status, 200);
  const r = await call(e, "POST", `/tests/${t.id}/share`);
  assert.equal(r.status, 429);
  assert.equal(r.json.reason, "rate_limited");
});

// Final review Important #3: free-text errors and notes (which can hold a router's response body)
// never reach a public report.
test("a public report carries only safe step fields", async () => {
  const e = env();
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const site = (await call(e, "POST", "/sites", { body })).json.site;
  const steps = [{ kind: "llm", phase: "end", ok: false, error: "LLM HTTP 401: invalid key sk-or-v1-abcd… for account jane@example.com", note: "private router https://10.0.0.5" }, { kind: "remote_call", phase: "end", peerOrigin: "partner.example", network: "n", agent: "a", tool: "t", ms: 12, ok: true }];
  const t = (await call(e, "POST", `/sites/${site.id}/tests`, { body: { ...run, outcome: "failed", reason: "model_error", steps } })).json.test;
  const token = (await call(e, "POST", `/tests/${t.id}/share`)).json.token;
  const r = (await pub(e, `/reports/${token}`)).json.report;
  assert.ok(!/sk-or|jane@|10\.0\.0\.5|LLM HTTP/.test(JSON.stringify(r)), "no free text");
  assert.deepEqual(r.test.steps, [{ kind: "llm", phase: "end", ok: false }, { kind: "remote_call", phase: "end", peerOrigin: "partner.example", network: "n", agent: "a", tool: "t", ms: 12, ok: true }]);
  assert.equal(r.test.reason, "model_error");
});

// Final review Important #4: the page can tell which tests are shared, so it can always stop them.
test("site detail says which tests are shared", async () => {
  const e = env();
  const { site, test: t } = await tested(e);
  const second = (await call(e, "POST", `/sites/${site.id}/tests`, { body: { ...run, startedAt: "2026-11-24T02:00:00.000Z", endedAt: "2026-11-24T02:00:01.000Z" } })).json.test;
  await call(e, "POST", `/tests/${t.id}/share`);
  const tests = (await call(e, "GET", `/sites/${site.id}`)).json.tests;
  assert.deepEqual(tests.map((x) => [x.id, x.shared]), [[second.id, false], [t.id, true]]);
});
