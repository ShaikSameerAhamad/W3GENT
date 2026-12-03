// O3: the call hook's reports, and how Callers shows them.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { countCall, dropOldCalls } from "../src/calls.js";
import { env, callWorker, S2 } from "./helpers.mjs";
import { serve, call, addSite, verify, BASE } from "./owner-helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));
const CALLER = "https://mendwell-agentic.vercel.app";
const HOST = "mendwell-agentic.vercel.app";
const W3 = "w3gent.vercel.app";

async function setup(over = {}) {
  const s = {};
  serve(s);
  const e = env(over);
  const site = await addSite(e);
  await verify(e, s, site);
  const key = (await call(e, "POST", `/sites/${site.id}/kit`, { body: {} })).json.key;
  return { e, s, site, key };
}
const entry = (over = {}) => ({ caller: CALLER, action: "get_part_availability", effect: "read", outcome: "ok", ms_bucket: "<500", n: 1, ...over });
const report = (e, key, calls, origin = BASE) => callWorker(worker, e, "POST", "/public/calls", { body: JSON.stringify({ key, calls }), headers: { origin } });
const calls = async (e, site, secret) => (await call(e, "GET", `/sites/${site.id}/analytics?days=7`, secret ? { secret } : {})).json.calls;
const stat = (e, metric) => e.DB.raw.prepare("SELECT SUM(value) AS n FROM product_stats WHERE metric=?").get(metric).n ?? 0;
const rows = (e) => e.DB.raw.prepare("SELECT COUNT(*) AS n FROM call_totals WHERE channel='hook'").get().n;

test("an accepted report shows in Callers as reported by the hook", async () => {
  const { e, site, key } = await setup();
  assert.equal((await report(e, key, [entry({ n: 4 })])).status, 204);
  const c = await calls(e, site);
  assert.equal(c.total, 4);
  assert.deepEqual([c.callers[0].caller, c.callers[0].source, c.callers[0].calls], [HOST, "hook", 4]);
  assert.equal(c.hook.installed, true);
  assert.ok(c.hook.lastReportAt);
  assert.equal(c.hook.droppedToday, false);
});

test("a report from another origin, with an unknown or replaced key, is refused", async () => {
  const { e, site, key } = await setup();
  assert.equal((await report(e, key, [entry()], "https://evil.example")).status, 403);
  assert.equal((await report(e, "w3rk_" + "x".repeat(43), [entry()])).status, 403);
  await call(e, "POST", `/sites/${site.id}/kit`, { body: { replaceKey: true } });
  assert.equal((await report(e, key, [entry()])).status, 403);
  assert.equal(rows(e), 0);
});

test("any verified workspace's key counts into the same site", async () => {
  const { e, s, site, key } = await setup();
  const other = await addSite(e, S2);
  await verify(e, s, other, S2);
  const key2 = (await call(e, "POST", `/sites/${other.id}/kit`, { secret: S2, body: {} })).json.key;
  await report(e, key, [entry({ n: 2 })]);
  await report(e, key2, [entry({ n: 3 })]);
  assert.equal((await calls(e, site)).total, 5);
  assert.equal((await calls(e, other, S2)).total, 5);
  assert.equal(stat(e, "hook_first_report"), 1);
});

test("junk is skipped or clamped, and oversized reports are refused", async () => {
  const { e, site, key } = await setup();
  assert.equal((await report(e, key, [entry({ n: 1e9 })])).status, 204);
  assert.equal((await calls(e, site)).total, 100);
  assert.equal((await report(e, key, [entry({ caller: "javascript:alert(1)" }), entry({ action: "DROP TABLE" }), entry({ outcome: "maybe" }), entry({ n: -4 }), null, "x"])).status, 204);
  assert.equal((await calls(e, site)).total, 100);
  assert.equal((await report(e, key, Array.from({ length: 51 }, () => entry()))).status, 400);
  assert.equal((await callWorker(worker, e, "POST", "/public/calls", { body: "not json", headers: { origin: BASE } })).status, 400);
  assert.equal((await report(e, key, [entry({ pad: "x".repeat(17000) })])).status, 400);
});

test("fifty different entries are all counted", async () => {
  const { e, site, key } = await setup();
  const many = Array.from({ length: 50 }, (_, i) => entry({ caller: `https://c${i}.example`, n: 3 }));
  assert.equal((await report(e, key, many)).status, 204);
  assert.equal((await calls(e, site)).total, 150);
});

test("over the daily batch or row limit, reports are dropped silently and Callers says so", async () => {
  const batch = await setup({ HOOK_BATCHES_DAY: "2" });
  for (let i = 0; i < 3; i++) assert.equal((await report(batch.e, batch.key, [entry()])).status, 204);
  const a = await calls(batch.e, batch.site);
  assert.deepEqual([a.total, a.hook.droppedToday], [2, true]);
  const row = await setup({ HOOK_ROWS_DAY: "3" });
  await report(row.e, row.key, [entry()]);
  assert.equal((await report(row.e, row.key, [entry(), entry({ action: "find_compatible_parts" })])).status, 204);
  const b = await calls(row.e, row.site);
  assert.deepEqual([b.total, b.hook.droppedToday], [1, true]);
});

test("a paused site records nothing", async () => {
  const { e, site, key } = await setup();
  e.DB.raw.prepare("INSERT INTO hook_pauses(base, at) VALUES(?,?)").run(BASE, new Date().toISOString());
  assert.equal((await report(e, key, [entry()])).status, 204);
  assert.equal((await calls(e, site)).total, 0);
});

test("a W3GENT call seen both ways on one day is counted once, as the hook saw it", async () => {
  const { e, site, key } = await setup();
  const now = new Date().toISOString();
  for (let i = 0; i < 3; i++) await countCall(e.DB, { base: BASE, caller: W3, actionName: "get_part_availability", channel: "link", outcome: "ok" }, now);
  await report(e, key, [entry({ caller: "https://" + W3, n: 5 })]);
  const c = await calls(e, site);
  assert.equal(c.total, 5);
  assert.deepEqual([c.callers[0].calls, c.callers[0].channels.link, c.callers[0].source], [5, 3, "hook"]);
  assert.equal(c.byDay.at(-1).parts[0].n, 5);
});

test("a hook caller is news once, at its third call; W3GENT itself never is", async () => {
  const { e, key } = await setup();
  const news = () => e.DB.raw.prepare("SELECT detail FROM site_events WHERE kind='new_caller'").all().map((r) => JSON.parse(r.detail).caller);
  await report(e, key, [entry({ n: 2 })]);
  assert.deepEqual(news(), []);
  await report(e, key, [entry({ n: 2 })]);
  await report(e, key, [entry({ n: 2 })]);
  assert.deepEqual(news(), [HOST]);
  for (let i = 0; i < 4; i++) await countCall(e.DB, { base: BASE, caller: W3, actionName: "get_part_availability", channel: "link", outcome: "ok" }, new Date().toISOString());
  await report(e, key, [entry({ caller: "https://" + W3, n: 5 })]);
  assert.deepEqual(news(), [HOST]);
});

test("hook rows are dropped after 90 days", async () => {
  const { e, key } = await setup();
  await report(e, key, [entry()]);
  await dropOldCalls(e.DB, new Date(Date.now() + 91 * 86400000).toISOString());
  assert.equal(rows(e), 0);
});

test("a hook report for one action doesn't erase W3GENT's count of the others, or a larger count", async () => {
  const { e, site, key } = await setup();
  const now = new Date().toISOString();
  for (const [actionName, times] of [["get_part_availability", 4], ["find_compatible_parts", 3]]) for (let i = 0; i < times; i++) await countCall(e.DB, { base: BASE, caller: W3, actionName, channel: "link", outcome: "ok" }, now);
  await report(e, key, [entry({ caller: "https://" + W3, n: 1 })]);
  const c = await calls(e, site);
  assert.equal(c.total, 7);
  assert.equal(c.byDay.at(-1).parts[0].n, 7);
});

test("one site can't use up the other sites' daily rows", async () => {
  const { e, site, key } = await setup({ HOOK_ROWS_SITE_DAY: "4", HOOK_ROWS_DAY: "100" });
  for (let i = 0; i < 4; i++) await report(e, key, [entry()]);
  const c = await calls(e, site);
  assert.deepEqual([c.total, c.hook.droppedToday], [2, true]);
  assert.equal(e.DB.raw.prepare("SELECT count FROM rate_limits WHERE bucket LIKE 'hookrows:%'").get().count, 4);
});
