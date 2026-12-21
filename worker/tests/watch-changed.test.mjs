// A provider tells W3GENT the moment its feed changed: W3GENT reads the provider's own feed at once,
// so an alert goes out in seconds rather than at the next minute's check. The ping carries no value,
// so it can't fake an alert, and it reads only feeds someone already watches, at most every 10 seconds.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { callWorker } from "./helpers.mjs";
import { env, S1 } from "./helpers.mjs";
import { serve, restoreFetch, call, feed, BASE, FEED_URL } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const MENDWELL = "https://mendwell-agentic.vercel.app";
const ping = (e, body, ip = "203.0.113.7") => callWorker(worker, e, "POST", "/public/changed", { body, headers: { "x-client-ip": ip } });

async function watching(envOver = {}) {
  const s = { decl: (await import("./reuse-helpers.mjs")).VOLT_DECL, feed: feed(0) };
  serve(s);
  const e = env(envOver);
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: S1 });
  const made = await call(e, "POST", "/watches/external", { body: { provider: BASE, item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, requestedBy: MENDWELL } });
  assert.equal(made.status, 200, made.text);
  return { e, s, id: made.json.watch.id };
}

test("a provider's ping checks the watches on its feed at once, and alerts once", async () => {
  const { e, s, id } = await watching();
  const before = s.feedRequests;
  s.feed = feed(5, 5);
  const r = await ping(e, { feed: FEED_URL });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual({ checked: r.json.checked, events: r.json.events }, { checked: 1, events: 1 });
  assert.equal(s.feedRequests, before + 1, "one read of the provider's own feed");
  const w = (await call(e, "GET", "/watches")).json.watches.find((x) => x.id === id);
  assert.equal(w.lastValue, 5);
  // The every-minute pass's record is the cron's alone.
  assert.equal(await e.DB.prepare("SELECT value FROM ops_state WHERE key='watch_run'").first(), null);
});

test("a ping can't fake an alert: W3GENT believes only the feed", async () => {
  const { e } = await watching();
  const r = await ping(e, { feed: FEED_URL, stock: 9 });
  assert.equal(r.status, 400, "a ping carries nothing but the feed address");
  const r2 = await ping(e, { feed: FEED_URL });
  assert.equal(r2.json.events, 0, "stock is still 0");
});

test("pings in the same 10 seconds read the feed once", async () => {
  const { changedRoute } = await import("../src/watch-changed.js");
  const { e, s } = await watching();
  s.feed = feed(5, 5);
  const at = (now) => changedRoute(e.DB, new Request("https://worker.test/public/changed", { method: "POST", body: JSON.stringify({ feed: FEED_URL }) }), e, now).then((r) => r.json());
  assert.equal((await at("2026-12-21T08:00:01.000Z")).checked, 1, "read even right after the watch started");
  const reads = s.feedRequests;
  assert.equal((await at("2026-12-21T08:00:09.000Z")).checked, 0);
  assert.equal(s.feedRequests, reads, "not read again");
  assert.equal((await at("2026-12-21T08:00:11.000Z")).checked, 1);
});

test("a ping for a feed nobody watches reads nothing", async () => {
  const { e, s } = await watching();
  const reads = s.feedRequests;
  const r = await ping(e, { feed: "https://example.com/feed.json" });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.checked, 0);
  assert.equal(s.feedRequests, reads);
});

test("a ping that isn't a feed address is refused", async () => {
  const { e } = await watching();
  for (const body of ["not json", { feed: "http://voltparts-agentic.vercel.app/x" }, { feed: "voltparts" }, {}, { feed: "https://a.b/" + "x".repeat(400) }]) {
    assert.equal((await ping(e, body)).status, 400, JSON.stringify(body));
  }
});

test("pings are limited per address each day", async () => {
  const { e } = await watching({ CHANGE_PINGS_IP_DAY: "2" });
  assert.equal((await ping(e, { feed: FEED_URL })).status, 200);
  assert.equal((await ping(e, { feed: FEED_URL })).status, 200);
  assert.equal((await ping(e, { feed: FEED_URL })).status, 429);
  assert.equal((await ping(e, { feed: FEED_URL }, "198.51.100.2")).status, 200, "another address has its own allowance");
});

test("the ping is answered at once and the check finishes in the background, so a caller that hangs up can't stop it", async () => {
  const { e, s, id } = await watching();
  s.feed = feed(5, 5);
  const waits = [];
  const res = await worker.fetch(
    new Request("https://worker.test/public/changed", { method: "POST", headers: { "x-demo-auth": (await import("./helpers.mjs")).KEY, "x-client-ip": "203.0.113.7", "content-type": "application/json" }, body: JSON.stringify({ feed: FEED_URL }) }),
    e,
    { waitUntil: (p) => waits.push(p) },
  );
  assert.equal(res.status, 202, await res.clone().text());
  assert.deepEqual(await res.json(), { ok: true, accepted: true });
  assert.equal(waits.length, 1, "the check runs in waitUntil");
  await Promise.all(waits);
  const w = (await call(e, "GET", "/watches")).json.watches.find((x) => x.id === id);
  assert.equal(w.lastValue, 5, "and it completed");
});
