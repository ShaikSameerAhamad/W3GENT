// Differentiator 7: the four abilities other agents use. Public data only, bounded, and
// start_watch creates nothing.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, runTool, siteCheck, pruneChecks } from "../src/agent-tools.js";
import { env, ctx, fakeWeb, later, watchArgs, restoreFetch, SITE, BASE } from "./agent-helpers.mjs";

afterEach(restoreFetch);

test("four tools, each with an object schema that allows nothing extra", () => {
  assert.deepEqual(TOOLS.map((t) => t.name), ["search_sites", "check_site", "list_watchable", "start_watch"]);
  for (const t of TOOLS) {
    assert.equal(t.inputSchema.type, "object", t.name);
    assert.equal(t.inputSchema.additionalProperties, false, t.name);
    assert.ok(t.description.length > 40, t.name);
  }
});

test("search filters by words and says the text is the sites' own", async () => {
  fakeWeb();
  const r = await runTool("search_sites", { text: "pizza" }, ctx(env()));
  assert.equal(r.ok, true);
  assert.deepEqual(r.sites.map((s) => s.name), ["Pizza Place"]);
  assert.equal(r.total, 1);
  assert.match(r.note, /own words/);
  assert.equal((await runTool("search_sites", { limit: 1 }, ctx(env()))).sites.length, 1);
});

test("check_site finds the first network, passes, and keeps the answer for 6 hours", async () => {
  const web = fakeWeb();
  const e = env();
  const first = await runTool("check_site", { site: SITE + "/" }, ctx(e));
  assert.equal(first.ok, true);
  assert.equal(first.passed, true);
  assert.equal(first.network, "shop_net");
  assert.equal(first.cached, false);
  const seen = web.log.length;
  const again = await runTool("check_site", { site: SITE }, ctx(e, { now: later(5) }));
  assert.equal(again.cached, true);
  assert.equal(again.checkedAt, first.checkedAt);
  assert.equal(web.log.length, seen);
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e, { now: later(7) }))).cached, false);
});

test("a failed check is kept only 10 minutes", async () => {
  const web = fakeWeb({ broken: true });
  const e = env();
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e))).passed, false);
  web.broken = false;
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e, { now: later(0.1) }))).passed, false);
  assert.equal((await runTool("check_site", { site: SITE }, ctx(e, { now: later(0.2) }))).passed, true);
});

test("private, non-https and malformed addresses are refused before any request", async () => {
  const web = fakeWeb();
  for (const site of ["http://shop.example", "https://127.0.0.1", "https://10.0.0.8/x", "https://[::1]", "https://localhost", "https://a:b@shop.example", "https://shop.example/?q=1", "nonsense", "", null, 7]) {
    const r = await runTool("check_site", { site }, ctx(env()));
    assert.deepEqual([r.ok, r.reason], [false, "invalid_site"], String(site));
  }
  assert.equal((await runTool("check_site", { site: SITE, network: "../x" }, ctx(env()))).reason, "invalid_network");
  assert.equal(web.log.length, 0);
});

test("fresh checks are limited per caller, per checked host and in total", async () => {
  fakeWeb();
  for (const [name, who] of [["AGENT_IP_CHECKS_DAY", "ip"], ["AGENT_HOST_CHECKS_DAY", "host"], ["AGENT_CHECKS_DAY", "all"]]) {
    const e = env({ [name]: "1" });
    assert.equal((await runTool("check_site", { site: SITE }, ctx(e))).ok, true, who);
    const r = await runTool("check_site", { site: SITE + "/other" }, ctx(e));
    assert.deepEqual([r.ok, r.reason], [false, "rate_limited"], who);
  }
});

test("the badge reuses a day-old answer, and an older one when no fresh check is allowed", async () => {
  fakeWeb();
  const e = env({ AGENT_HOST_CHECKS_DAY: "1" });
  const first = await siteCheck({ site: SITE }, ctx(e), { badge: true });
  assert.equal((await siteCheck({ site: SITE }, ctx(e, { now: later(23) }), { badge: true })).cached, true);
  await siteCheck({ site: SITE }, ctx(e, { now: later(25) }), { badge: true });
  // Half an hour later the same answer is still young.
  assert.equal((await siteCheck({ site: SITE }, ctx(e, { now: later(25.5) }), { badge: true })).checkedAt, later(25));
  await runTool("check_site", { site: SITE + "/x" }, ctx(e, { now: later(50) }));
  const stale = await siteCheck({ site: SITE }, ctx(e, { now: later(50) }), { badge: true });
  assert.equal(stale.ok, true);
  assert.equal(stale.checkedAt, later(25));
  assert.ok(first.checkedAt);
});

test("old check rows are deleted after 30 days", async () => {
  fakeWeb();
  const e = env();
  await runTool("check_site", { site: SITE }, ctx(e));
  const count = async () => Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM site_checks").first()).n);
  await pruneChecks(e.DB, later(24 * 29));
  assert.equal(await count(), 1);
  await pruneChecks(e.DB, later(24 * 31));
  assert.equal(await count(), 0);
});

test("list_watchable reads only the provider's declaration", async () => {
  fakeWeb();
  const r = await runTool("list_watchable", { site: BASE }, ctx(env()));
  assert.equal(r.ok, true);
  assert.equal(r.provider.origin, BASE);
  assert.ok(r.feeds[0].fields.includes("stock"));
  const none = await runTool("list_watchable", { site: SITE }, ctx(env()));
  assert.deepEqual([none.ok, none.provider, none.feeds], [true, null, []]);
  assert.equal((await runTool("list_watchable", { site: BASE + "/x" }, ctx(env()))).reason, "invalid_site");
});

test("start_watch returns W3GENT's own page and writes no watch", async () => {
  fakeWeb();
  const e = env();
  const r = await runTool("start_watch", watchArgs(), ctx(e));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.created, false);
  const url = new URL(r.url);
  assert.equal(url.origin + url.pathname, "https://w3gent.vercel.app/watch");
  assert.deepEqual(Object.fromEntries(url.searchParams), { provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: "0", action: "get_part_availability" });
  assert.match(r.nextStep, /person/);
  for (const t of ["watches", "workspaces", "watch_events"]) assert.equal(Number((await e.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n), 0, t);
});

test("start_watch refuses what W3GENT couldn't watch", async () => {
  fakeWeb();
  const cases = [
    [{ site: SITE }, "not_watchable"],
    [{ action: "reserve_part" }, "not_watchable"],
    [{ field: "sku" }, "invalid_condition"],
    [{ op: "contains" }, "invalid_condition"],
    [{ value: "many" }, "invalid_condition"],
    [{ item: "" }, "invalid_item"],
    [{ item: "x".repeat(101) }, "invalid_item"],
    [{ site: "https://10.0.0.1" }, "invalid_site"],
  ];
  for (const [over, reason] of cases) {
    const r = await runTool("start_watch", watchArgs(over), ctx(env()));
    assert.deepEqual([r.ok, r.reason], [false, reason], JSON.stringify(over));
  }
});

test("each call counts against the caller's day, and an unknown tool is refused", async () => {
  fakeWeb();
  const e = env({ AGENT_IP_REQUESTS_DAY: "2" });
  await runTool("search_sites", {}, ctx(e));
  await runTool("search_sites", {}, ctx(e));
  assert.equal((await runTool("search_sites", {}, ctx(e))).reason, "rate_limited");
  assert.equal((await runTool("search_sites", {}, ctx(e, { ip: "203.0.113.6" }))).ok, true);
  assert.equal((await runTool("drop_tables", {}, ctx(e))).reason, "unknown_tool");
  assert.equal((await runTool("search_sites", "x", ctx(env()))).reason, "invalid_arguments");
  assert.equal((await runTool("search_sites", { extra: 1 }, ctx(env()))).reason, "invalid_arguments");
});
