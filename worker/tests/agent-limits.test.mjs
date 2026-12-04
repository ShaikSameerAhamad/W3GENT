// Review of differentiator 7: one caller must not use up what everyone shares, and a refused
// request must cost no database writes.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { callWorker } from "./helpers.mjs";
import { runTool, siteCheck, callerOf } from "../src/agent-tools.js";
import { env, ctx, fakeWeb, later, watchArgs, restoreFetch, SITE, BASE } from "./agent-helpers.mjs";
import { DECL_URL } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const other = { ip: "198.51.100.7" };
const writes = async (e) => Number((await e.DB.prepare("SELECT COALESCE(SUM(count),0) AS n FROM rate_limits").first()).n);

test("one caller gets only a share of a site's fresh checks", async () => {
  fakeWeb();
  const e = env();
  for (let i = 0; i < 40; i++) await runTool("check_site", { site: `${SITE}/p${i}` }, ctx(e));
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e, other))).ok, true);
});

test("a trailing dot is the same host", async () => {
  const web = fakeWeb();
  const e = env({ AGENT_HOST_CHECKS_DAY: "1" });
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e))).ok, true);
  const again = await runTool("check_site", { site: "https://shop.example." }, ctx(e));
  assert.equal(again.cached, true);
  assert.equal(web.log.some((u) => u.includes("example./")), false);
});

test("bad watch arguments read nothing, and repeat calls reuse the declaration", async () => {
  const web = fakeWeb();
  const e = env();
  for (const over of [{ field: "no spaces allowed" }, { op: "contains" }, { value: "x" }, { value: Infinity }]) assert.equal((await runTool("start_watch", watchArgs(over), ctx(e))).reason, "invalid_condition");
  assert.equal(web.log.length, 0);
  for (let i = 0; i < 20; i++) await runTool("start_watch", watchArgs({ field: "nope" }), ctx(e));
  assert.equal(web.log.filter((u) => u === DECL_URL).length, 1);
  assert.equal((await runTool("list_watchable", { site: BASE }, ctx(e, other))).ok, true);
});

test("a refused request writes nothing", async () => {
  fakeWeb();
  const e = env({ AGENT_IP_REQUESTS_DAY: "2", AGENT_HOST_CHECKS_DAY: "1" });
  await runTool("search_sites", {}, ctx(e));
  await runTool("search_sites", {}, ctx(e));
  const full = await writes(e);
  for (let i = 0; i < 5; i++) assert.equal((await runTool("search_sites", {}, ctx(e))).reason, "rate_limited");
  assert.equal(await writes(e), full);
  await siteCheck({ site: SITE }, ctx(e, other), { badge: true });
  const spent = await writes(e);
  for (let i = 0; i < 5; i++) await siteCheck({ site: `${SITE}/x${i}` }, ctx(e, other), { badge: true });
  assert.equal(await writes(e), spent);
});

test("an IPv6 caller is its /64", () => {
  assert.equal(callerOf("2001:db8:1:2:aaaa::1"), callerOf("2001:0db8:0001:0002:ffff:ffff:ffff:ffff"));
  assert.notEqual(callerOf("2001:db8:1:2::1"), callerOf("2001:db8:1:3::1"));
  assert.equal(callerOf("203.0.113.5"), "203.0.113.5");
  assert.equal(callerOf("::ffff:203.0.113.5"), "::ffff:203.0.113.5");
});

test("a network file on another host is charged to that host, and the manifest is read once", async () => {
  const log = [];
  globalThis.fetch = async (url) => {
    log.push(String(url));
    const h = { headers: { "access-control-allow-origin": "*" } };
    if (String(url).endsWith("/agent-manifest.json")) return new Response(JSON.stringify({ networks: [{ name: "n", front_man: "a", hocon: "https://victim.example/f.json" }] }), h);
    return new Response(JSON.stringify({ tools: [{ name: "a" }, { name: "b" }] }), h);
  };
  const e = env({ AGENT_HOST_CHECKS_DAY: "1" });
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e))).passed, true);
  assert.equal(log.filter((u) => u.endsWith("/agent-manifest.json")).length, 1);
  const r = await runTool("check_site", { site: "https://second.example" }, ctx(e, other));
  assert.equal(r.reason, "rate_limited");
  assert.equal(log.filter((u) => u.startsWith("https://victim.example")).length, 1);
});

test("the badge rechecks a fail after an hour, and HEAD answers like GET", async () => {
  const web = fakeWeb({ broken: true });
  const e = env();
  await siteCheck({ site: SITE }, ctx(e), { badge: true });
  web.broken = false;
  assert.equal((await siteCheck({ site: SITE }, ctx(e, { now: later(0.5) }), { badge: true })).passed, false);
  assert.equal((await siteCheck({ site: SITE }, ctx(e, { now: later(1.5) }), { badge: true })).passed, true);
  const head = await callWorker(worker, env(), "HEAD", "/public/agent/card");
  assert.equal(head.status, 200);
});
