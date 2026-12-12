// Differentiator 7 through the Worker: MCP, A2A, the Agent Card, the check API and the badge,
// reachable only with the backend key (the site's proxy), and the daily clean-up.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { callWorker } from "./helpers.mjs";
import { env, fakeWeb, restoreFetch, SITE } from "./agent-helpers.mjs";

afterEach(restoreFetch);
const get = (e, path, opts) => callWorker(worker, e, "GET", path, opts);
const q = "?site=" + encodeURIComponent(SITE);

test("the agent routes need the backend key and no workspace", async () => {
  fakeWeb();
  const e = env();
  assert.equal((await get(e, "/public/agent/check" + q, { auth: null })).status, 403);
  const mcp = await callWorker(worker, e, "POST", "/public/agent/mcp", { body: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
  assert.equal(mcp.json.result.tools.length, 8); // four W3GENT tools and four Events tools
  const a2a = await callWorker(worker, e, "POST", "/public/agent/a2a", { body: { jsonrpc: "2.0", id: 1, method: "ListTasks" } });
  assert.equal(a2a.json.result.totalSize, 0);
  const card = await get(e, "/public/agent/card");
  assert.equal(card.json.supportedInterfaces[0].url, "https://w3gent.vercel.app/a2a");
  assert.match(card.headers.get("cache-control"), /max-age=3600/);
  assert.ok(card.headers.get("etag"));
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM workspaces").first()).n), 0);
});

test("the check API answers JSON any site may read", async () => {
  fakeWeb();
  const e = env();
  const r = await get(e, "/public/agent/check" + q);
  assert.equal(r.status, 200);
  assert.equal(r.json.passed, true);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  const bad = await get(e, "/public/agent/check?site=http://x.example");
  assert.deepEqual([bad.status, bad.json.reason], [400, "invalid_site"]);
  const limited = env({ AGENT_IP_REQUESTS_DAY: "0.5" });
  assert.equal((await get(limited, "/public/agent/check" + q)).status, 429);
});

test("the badge says only what was checked, and when", async () => {
  const web = fakeWeb();
  const e = env();
  const ok = await get(e, "/public/agent/badge" + q);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(ok.headers.get("cache-control"), /max-age=3600/);
  assert.match(ok.text, /W3GENT files check/);
  assert.match(ok.text, /passed \d{1,2} \w{3} \d{4}/);
  assert.doesNotMatch(ok.text, /verified|certified|conform|shop\.example|<script/i);
  const writes = async () => Number((await e.DB.prepare("SELECT COALESCE(SUM(count),0) AS n FROM rate_limits").first()).n);
  const before = await writes();
  await get(e, "/public/agent/badge" + q);
  assert.equal(await writes(), before, "a cached view writes nothing");
  web.broken = true;
  assert.match((await get(env(), "/public/agent/badge" + q)).text, /failed/);
  const none = await get(e, "/public/agent/badge?site=%3Cscript%3E");
  assert.equal(none.status, 200);
  assert.match(none.text, /not checked/);
  assert.doesNotMatch(none.text, /<script/);
});

test("the daily run deletes checks older than 30 days and old counters", async () => {
  fakeWeb();
  const e = env();
  await get(e, "/public/agent/check" + q);
  await e.DB.prepare("UPDATE site_checks SET checked_at='2026-01-01T00:00:00.000Z'").run();
  await e.DB.prepare("UPDATE rate_limits SET day='2026-01-01'").run();
  const waits = [];
  await worker.scheduled({ cron: "17 3 * * *", scheduledTime: Date.now() }, e, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  for (const t of ["site_checks", "rate_limits"]) assert.equal(Number((await e.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n), 0, t);
});
