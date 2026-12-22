// Differentiator 4: one alert when conditions on two sites are both true.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runWatches } from "../src/watch-run.js";
import { env, S2, callWorker } from "./helpers.mjs";
import worker from "../src/index.js";
import { serve, restoreFetch, call, siteWithCapabilities, VOLT_DECL, feed } from "./reuse-helpers.mjs";
import { pushEnv, receiverKeys, decryptAes128gcm } from "./push-helpers.mjs";

afterEach(restoreFetch);
const M = "https://mendwell-agentic.vercel.app";
const M_DECL = {
  version: "w3gent.capabilities/v1",
  provider: { name: "Mendwell", origin: M, network_url: M + "/repair_service" },
  capabilities: [{ action_name: "get_open_slots", effect: "read", reuse: "read", embed_origins: "*", watch: { feed_url: M + "/api/public/slots.json", item_key: "serviceId", safe_fields: [{ name: "days_to_next_slot", type: "integer" }], min_poll_interval_seconds: 60, followup_action: "book_appointment" } }],
};
const slots = (days) => ({ ok: true, updatedAt: new Date().toISOString(), items: [{ serviceId: "battery", days_to_next_slot: days }] });
const T0 = Date.now() - 600000; // recent: the inbox only lists recent alerts as waiting
const at = (min) => new Date(T0 + min * 60000).toISOString();

async function setup({ stock = 0, days = 5 } = {}) {
  const s = { decl: VOLT_DECL, feed: feed(stock, 4), days };
  serve(s);
  const base = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) === M + "/.well-known/w3gent.json") return new Response(JSON.stringify(M_DECL));
    if (String(url) === M + "/api/public/slots.json") return s.slotsDown ? new Response("x", { status: 500 }) : new Response(JSON.stringify(slots(s.days)));
    return base(url, init);
  };
  const e = env(await pushEnv({ PUSH_PER_RUN: "5" }));
  const volt = (await siteWithCapabilities(e)).caps.get_part_availability;
  const site = (await call(e, "POST", "/sites", { body: { networkUrl: M + "/repair_service", source: "url", manifestHash: "c".repeat(64), networkHash: "d".repeat(64), snapshot: { name: "repair_service", frontMan: "x", agents: [], edges: [] } } })).json.site;
  const mc = (await call(e, "POST", `/sites/${site.id}/capabilities`, { body: { bridgeUrl: M + "/bridge/action-bridge.html", providerName: "Mendwell", catalog: [{ name: "get_open_slots", description: "Slots.", effect: "read", availability: "bridge", inputSchema: { type: "object", properties: {}, required: [] } }] } })).json.capabilities[0];
  const keys = receiverKeys();
  await call(e, "POST", "/push/subscriptions", { body: { endpoint: "https://fcm.googleapis.com/fcm/send/one", keys: keys.sub } });
  const a = { capabilityId: volt.id, itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0 };
  const b = { capabilityId: mc.id, itemValue: "battery", field: "days_to_next_slot", op: "lte", value: 2 };
  const make = (body) => call(e, "POST", "/watch-pairs", { body: { cadence: 60, a, b, ...body } });
  const due = (min) => e.DB.raw.prepare("UPDATE watches SET due_at=?").run(at(min));
  const run = async (min) => (due(min), runWatches(e.DB, e, at(min)));
  const rows = () => e.DB.raw.prepare("SELECT * FROM watch_events ORDER BY pair_secondary").all().map((r) => ({ ...r }));
  return { e, s, a, b, make, run, rows, keys };
}

test("a pair is two watches on two providers, and neither alerts on its own", async () => {
  const x = await setup();
  const r = await x.make();
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.pair.watches.length, 2);
  assert.deepEqual(r.json.pair.watches.map((w) => w.pairId), [r.json.pair.id, r.json.pair.id]);
  x.s.feed = feed(3, 7);
  await x.run(1);
  assert.equal(x.rows().length, 0, "stock alone");
  x.s.feed = feed(0, 8);
  x.s.days = 1;
  await x.run(2);
  assert.equal(x.rows().length, 0, "slot alone");
});

test("both true together makes one push, two linked events, and once only until one goes false", async () => {
  const x = await setup();
  await x.make();
  x.s.feed = feed(3, 7);
  x.s.days = 1;
  const first = await x.run(1);
  assert.equal(first.pushed, 1);
  assert.equal(x.s.pushes.length, 1);
  const [p, s] = x.rows();
  assert.deepEqual([p.pair_secondary, s.pair_secondary, p.pair_event === s.id, s.pair_event === p.id], [0, 1, true, true]);
  assert.ok(s.seen_at && s.pushed_at);
  const note = JSON.parse(decryptAes128gcm(Buffer.from(x.s.pushes[0].body), x.keys).toString());
  assert.match(note.title, /Both came true/);
  assert.match(note.body, /VoltParts.*Mendwell/);
  await x.run(2);
  assert.equal(x.rows().length, 2);
  x.s.days = 9;
  await x.run(3);
  x.s.days = 2;
  await x.run(4);
  assert.equal(x.rows().length, 4);
  assert.equal(x.s.pushes.length, 2);
});

test("a side that can't be read counts as not true", async () => {
  const x = await setup();
  await x.make();
  x.s.feed = feed(3, 7);
  x.s.days = 1;
  x.s.slotsDown = true;
  await x.run(1);
  assert.equal(x.rows().length, 0);
});

test("the inbox shows one alert for the pair, waiting until both steps are done", async () => {
  const x = await setup();
  await x.make();
  x.s.feed = feed(3, 7);
  x.s.days = 1;
  await x.run(1);
  const [p, s] = x.rows();
  const inbox = async () => (await call(x.e, "GET", "/inbox")).json;
  assert.equal((await inbox()).waiting.length, 1);
  assert.equal((await inbox()).unread, 1);
  await call(x.e, "POST", "/action-attempts", { body: { watchEventId: p.id, status: "confirmed", providerReference: "VP-1" } });
  assert.equal((await inbox()).waiting.length, 1, "the booking is still to do");
  await call(x.e, "POST", "/action-attempts", { body: { watchEventId: s.id, status: "confirmed", providerReference: "MW-1" } });
  assert.equal((await inbox()).waiting.length, 0);
  const detail = (await call(x.e, "GET", `/watches/${p.watch_id}/events/${p.id}`)).json;
  assert.equal(detail.partner.watch.provider.name, "Mendwell");
  assert.equal(detail.partner.event.id, s.id);
  assert.equal(detail.event.latestAttempt.providerReference, "VP-1");
});

test("pause, resume and delete act on both", async () => {
  const x = await setup();
  const [w1, w2] = (await x.make()).json.pair.watches;
  const status = () => x.e.DB.raw.prepare("SELECT status FROM watches").all().map((r) => r.status);
  await call(x.e, "POST", `/watches/${w2.id}/pause`);
  assert.deepEqual(status(), ["paused", "paused"]);
  await call(x.e, "POST", `/watches/${w1.id}/resume`);
  assert.deepEqual(status(), ["active", "active"]);
  await call(x.e, "DELETE", `/watches/${w1.id}`);
  assert.deepEqual(status(), []);
});

test("a pair needs two providers, valid sides and this workspace's capabilities; a refused pair leaves nothing", async () => {
  const x = await setup();
  assert.equal((await x.make({ b: x.a })).json.reason, "same_provider");
  assert.equal((await x.make({ b: { ...x.b, field: "nope" } })).status, 422);
  assert.equal((await x.make({ a: { ...x.a, extra: 1 } })).status, 400);
  await callWorker(worker, x.e, "POST", "/workspace/ensure", { secret: S2 });
  assert.equal((await call(x.e, "POST", "/watch-pairs", { secret: S2, body: { cadence: 60, a: x.a, b: x.b } })).status, 404);
  assert.equal(x.e.DB.raw.prepare("SELECT COUNT(*) AS n FROM watches").get().n, 0);
});

// Final review.
const bothTrue = async () => {
  const x = await setup();
  const pair = (await x.make()).json.pair;
  x.s.feed = feed(3, 7);
  x.s.days = 1;
  await x.run(1);
  return { ...x, pair };
};

test("a failed read or a pause doesn't send the same alert again", async () => {
  const x = await bothTrue();
  x.s.slotsDown = true;
  await x.run(2);
  x.s.slotsDown = false;
  await x.run(20);
  assert.equal(x.rows().length, 2, "after a failed read");
  await call(x.e, "POST", `/watches/${x.pair.watches[0].id}/pause`);
  await call(x.e, "POST", `/watches/${x.pair.watches[0].id}/resume`);
  await x.run(21);
  assert.equal(x.rows().length, 2, "after pause and resume");
});

test("a site's own start_watch never joins a paired watch", async () => {
  const x = await setup();
  await x.make();
  const body = { provider: M, actionName: "get_open_slots", item: "battery", field: "days_to_next_slot", op: "lte", value: 2, cadence: 60, requestedBy: "https://voltparts-agentic.vercel.app" };
  const r = (await call(x.e, "POST", "/watches/external", { body })).json;
  assert.equal(r.existing, undefined, JSON.stringify(r));
  assert.equal(r.watch.pairId, null);
});

test("removing one provider's site removes the whole pair", async () => {
  const x = await bothTrue();
  const siteId = x.pair.watches[1].siteId;
  assert.equal((await call(x.e, "DELETE", `/sites/${siteId}`)).status, 200);
  assert.equal(x.e.DB.raw.prepare("SELECT COUNT(*) AS n FROM watches").get().n, 0);
  assert.equal(x.rows().length, 0);
});

test("if writing the alert fails, the pair is not marked as alerted and pushes still go out", async () => {
  const x = await setup();
  await x.make();
  x.s.feed = feed(3, 7);
  x.s.days = 1;
  const batch = x.e.DB.batch.bind(x.e.DB);
  let fail = true;
  x.e.DB.batch = (list) => (fail && list.some((st) => /pair_secondary/.test(st.sql)) ? Promise.reject(new Error("too many subrequests")) : batch(list));
  const summary = await x.run(1);
  assert.equal(summary.pushed, 0);
  assert.equal(x.rows().length, 0);
  fail = false;
  await x.run(2);
  assert.equal(x.rows().length, 2);
});
