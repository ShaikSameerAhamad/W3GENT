import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { runWatches, recheckWatchDeclarations } from "../src/watch-run.js";
import { env, S2 } from "./helpers.mjs";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed } from "./reuse-helpers.mjs";
import { pushEnv, receiverKeys, decryptAes128gcm } from "./push-helpers.mjs";

afterEach(restoreFetch);
const clone = (v) => JSON.parse(JSON.stringify(v));
const T0 = Date.parse("2026-11-20T10:00:00.000Z"); // in the past: GET computes staleness from the real clock
const at = (minutes) => new Date(T0 + minutes * 60000).toISOString();

// A workspace with VoltParts, one active watch "BAT-PXL7A-01 stock > 0" (baseline false) and one
// push subscription. The watch is made due at T0.
async function setup({ envOver = {}, subscribe = true, cadence = 60 } = {}) {
  const s = { decl: VOLT_DECL, feed: feed(0, 4) };
  serve(s);
  const e = env(await pushEnv({ PUSH_PER_RUN: "3", ...envOver }));
  const { caps } = await siteWithCapabilities(e);
  const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence } })).json.watch;
  await e.DB.prepare("UPDATE watches SET due_at=?, last_ok_at=?, created_at=? WHERE id=?").bind(at(0), at(0), at(-1), w.id).run();
  const r = receiverKeys();
  if (subscribe) await call(e, "POST", "/push/subscriptions", { body: { endpoint: "https://fcm.googleapis.com/fcm/send/one", keys: r.sub } });
  return { e, s, w, r, caps };
}
const events = async (e) => (await e.DB.prepare("SELECT * FROM watch_events ORDER BY created_at").all()).results;
const watchRow = (e, id) => e.DB.prepare("SELECT * FROM watches WHERE id=?").bind(id).first();
const decrypt = (s, r, i = 0) => JSON.parse(decryptAes128gcm(Buffer.from(s.pushes[i].body), r).toString());

test("a false→true transition makes exactly one event and one push; the same revision next run makes none", async () => {
  const { e, s, w, r } = await setup();
  s.feed = feed(3, 7);
  const first = await runWatches(e.DB, e, at(0));
  assert.deepEqual({ checked: first.checked, events: first.events, pushed: first.pushed }, { checked: 1, events: 1, pushed: 1 });
  assert.equal(s.pushes.length, 1);
  const ev = (await events(e))[0];
  assert.equal(ev.observed, 3);
  assert.equal(ev.revision, "7");
  assert.equal(ev.dedupe_key, "rev:7");
  assert.ok(ev.pushed_at);
  const row = await watchRow(e, w.id);
  assert.equal(row.last_match, 1);
  assert.equal(row.due_at, at(1));
  const again = await runWatches(e.DB, e, at(1));
  assert.equal(again.events, 0);
  assert.equal(s.pushes.length, 1);
  assert.equal((await events(e)).length, 1);
  assert.ok((await call(e, "GET", "/activity")).json.items.some((a) => a.kind === "watch.matched"));
  void r;
});

test("a run that stops after the event is written doesn't duplicate it on the next run", async () => {
  const { e, s } = await setup({ envOver: { PUSH_PER_RUN: "0" } });
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  assert.equal((await events(e)).length, 1);
  assert.equal(s.pushes?.length ?? 0, 0, "the push wasn't sent (as if the run stopped)");
  // The watch is forced due again with its old baseline, as if its update had been lost too.
  await e.DB.prepare("UPDATE watches SET last_match=0, due_at=?").bind(at(1)).run();
  const next = await runWatches(e.DB, { ...e, PUSH_PER_RUN: "3" }, at(1));
  assert.equal(next.events, 0);
  assert.equal((await events(e)).length, 1);
  assert.equal(s.pushes.length, 1, "the queued event is pushed once");
});

test("true→false→true makes a second event", async () => {
  const { e, s } = await setup();
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  s.feed = feed(0, 8);
  await runWatches(e.DB, e, at(1));
  s.feed = feed(2, 9);
  await runWatches(e.DB, e, at(2));
  const all = await events(e);
  assert.deepEqual(all.map((x) => x.revision), ["7", "9"]);
  assert.equal(s.pushes.length, 2);
});

test("each feed is fetched once per run however many watches share it", async () => {
  const { e, s, caps } = await setup();
  for (const value of [1, 2, 3]) {
    const w = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value, cadence: 60 } })).json.watch;
    await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), w.id).run();
  }
  s.feedRequests = 0;
  const r = await runWatches(e.DB, e, at(0));
  assert.equal(r.checked, 4);
  assert.equal(s.feedRequests, 1);
});

test("a failing or hanging feed backs off, records the error, makes no event, and turns stale after three cadences", async () => {
  const { e, s, w } = await setup();
  s.feed = 503;
  await runWatches(e.DB, e, at(0));
  let row = await watchRow(e, w.id);
  assert.equal(row.failures, 1);
  assert.equal(row.last_error, "http_error");
  assert.equal(row.due_at, at(2), "cadence × 2");
  assert.equal((await events(e)).length, 0);
  s.feed = "timeout";
  await runWatches(e.DB, e, at(2));
  row = await watchRow(e, w.id);
  assert.equal(row.failures, 2);
  assert.equal(row.due_at, at(6), "cadence × 4");
  s.feed = JSON.stringify({ items: [] });
  await runWatches(e.DB, e, at(6));
  row = await watchRow(e, w.id);
  assert.equal(row.last_error, "item_not_found");
  assert.equal((await events(e)).length, 0);
  const listed = (await call(e, "GET", `/watches/${w.id}`)).json.watch;
  assert.equal(listed.stale, true, "no good read since T0, more than three minutes ago");
  assert.equal(s.pushes?.length ?? 0, 0);
});

test("the push payload holds the exact title, body, url and tag, and nothing personal", async () => {
  const { e, s, w, r } = await setup();
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  const ev = (await events(e))[0];
  assert.deepEqual(decrypt(s, r), {
    title: "Zorvane 7A battery back in stock · VoltParts",
    body: "Now: 3 in stock (seen 10:00 UTC). Nothing is reserved; open to recheck and decide.",
    url: `/app/waits/${w.id}/alert/${ev.id}`,
    tag: "watch-" + w.id, // O2 (D1 Task 8): a tag per watch, so a second alert renotifies
  });
  assert.equal(s.pushes[0].headers["content-encoding"], "aes128gcm");
});

test("pushes beyond PUSH_PER_RUN wait for the next run; an event without subscriptions is in-app only", async () => {
  const { e, s, caps } = await setup({ envOver: { PUSH_PER_RUN: "1" } });
  const w2 = (await call(e, "POST", "/watches", { body: { capabilityId: caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value: 1, cadence: 60 } })).json.watch;
  await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), w2.id).run();
  s.feed = feed(3, 7);
  const r1 = await runWatches(e.DB, e, at(0));
  assert.equal(r1.events, 2);
  assert.equal(s.pushes.length, 1);
  await runWatches(e.DB, e, at(1));
  assert.equal(s.pushes.length, 2);
  assert.ok((await events(e)).every((x) => x.pushed_at));
  const lone = await setup({ subscribe: false });
  lone.s.feed = feed(3, 7);
  await runWatches(lone.e.DB, lone.e, at(0));
  assert.ok((await events(lone.e))[0].pushed_at, "nothing to push to: marked done, still shown in the app");
  assert.equal((await call(lone.e, "GET", "/watches")).json.unread, 1);
});

test("a subscription answering 410 is deleted", async () => {
  const { e, s } = await setup();
  s.pushStatus = 410;
  s.feed = feed(3, 7);
  await runWatches(e.DB, e, at(0));
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()).n), 0);
  assert.ok((await events(e))[0].pushed_at, "no subscription left: done");
});

test("paused, withdrawn and not-yet-due watches are not checked", async () => {
  const { e, s, w } = await setup();
  await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(5), w.id).run();
  assert.equal((await runWatches(e.DB, e, at(0))).checked, 0);
  for (const status of ["paused", "withdrawn"]) {
    await e.DB.prepare("UPDATE watches SET status=?, due_at=? WHERE id=?").bind(status, at(0), w.id).run();
    assert.equal((await runWatches(e.DB, e, at(1))).checked, 0, status);
  }
  void s;
});

test("the daily recheck withdraws a watch whose feed the provider removed and keeps it on a timeout", async () => {
  const { e, s, w } = await setup();
  s.decl = "timeout";
  await recheckWatchDeclarations(e.DB, e, at(0));
  assert.equal((await watchRow(e, w.id)).status, "active");
  const d = clone(VOLT_DECL);
  delete d.capabilities[0].watch;
  s.decl = d;
  await recheckWatchDeclarations(e.DB, e, at(1));
  assert.equal((await watchRow(e, w.id)).status, "withdrawn");
  assert.ok((await call(e, "GET", "/activity")).json.items.some((a) => a.kind === "watch.withdrawn"));
});

test("scheduled dispatches by cron", async () => {
  const { e, s } = await setup();
  s.feed = feed(3, 7);
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  await e.DB.prepare("UPDATE watches SET due_at=?").bind(new Date(Date.now() - 1000).toISOString()).run();
  await worker.scheduled({ cron: "* * * * *" }, e, ctx);
  await Promise.all(waits);
  assert.equal((await events(e)).length, 1);
  s.feedRequests = 0;
  waits.length = 0;
  await worker.scheduled({ cron: "17 3 * * *" }, e, ctx);
  await Promise.all(waits);
  assert.equal(s.feedRequests, 0, "the daily job reads declarations, not feeds");
});

// 21 Dec 2026 (owner's test 6): three alerts with no browser to notify used up a run's 3 pushes,
// so a real browser alert waited 34 s for the every-minute run.
test("alerts with no browser to notify don't use up a run's pushes", async () => {
  const { e, s, w } = await setup({ envOver: { PUSH_PER_RUN: "0" } });
  const other = await siteWithCapabilities(e, { secret: S2 });
  for (let i = 0; i < 3; i++) {
    const x = (await call(e, "POST", "/watches", { secret: S2, body: { capabilityId: other.caps.get_part_availability.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gte", value: i + 1, cadence: 60 } })).json.watch;
    await e.DB.prepare("UPDATE watches SET due_at=? WHERE id=?").bind(at(0), x.id).run();
  }
  s.feed = feed(3, 7);
  assert.equal((await runWatches(e.DB, e, at(0))).events, 4);
  // The three alerts with no browser are first in the queue, as in the live run.
  await e.DB.prepare("UPDATE watch_events SET created_at=? WHERE watch_id<>?").bind(at(-1), w.id).run();
  await runWatches(e.DB, { ...e, PUSH_PER_RUN: "1" }, at(0));
  assert.equal(s.pushes?.length ?? 0, 1, "the one alert with a browser is sent in the same run");
  assert.ok((await events(e)).every((x) => x.pushed_at));
});
