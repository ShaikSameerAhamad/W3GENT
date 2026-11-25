import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { env, callWorker, S1, S2 } from "./helpers.mjs";
import { pushEnv, receiverKeys } from "./push-helpers.mjs";

const call = (e, method, path, opts = {}) => callWorker(worker, e, method, path, { secret: S1, ...opts });
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";
async function ready(over = {}) {
  const e = env(await pushEnv(over));
  await call(e, "POST", "/workspace/ensure");
  return e;
}
const sub = (endpoint = ENDPOINT, keys = receiverKeys().sub) => ({ endpoint, keys });

test("subscribing stores the endpoint and keys encrypted, never in plain text", async () => {
  const e = await ready();
  const s = sub();
  const r = await call(e, "POST", "/push/subscriptions", { body: s });
  assert.equal(r.status, 200, r.text);
  assert.match(r.json.subscription.id, /^psb_[0-9a-f]{12}$/);
  const row = await e.DB.prepare("SELECT * FROM push_subscriptions").first();
  const dump = JSON.stringify(row);
  for (const secret of [ENDPOINT, "abc123", s.keys.p256dh, s.keys.auth]) assert.ok(!dump.includes(secret), "row holds " + secret);
  const list = (await call(e, "GET", "/push/subscriptions")).json.subscriptions;
  assert.deepEqual(list.map((x) => ({ id: x.id, host: x.host })), [{ id: r.json.subscription.id, host: "fcm.googleapis.com" }]);
  // The same browser subscribing again replaces its row.
  await call(e, "POST", "/push/subscriptions", { body: s });
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()).n), 1);
  const kinds = (await call(e, "GET", "/activity")).json.items.map((a) => a.kind);
  assert.ok(kinds.includes("push.subscribed"));
  assert.ok(!JSON.stringify((await call(e, "GET", "/activity")).json).includes("abc123"));
});

test("a bad endpoint host is push_endpoint_not_allowed; malformed keys are invalid_subscription", async () => {
  const e = await ready();
  for (const endpoint of ["https://evil.test/push", "http://127.0.0.1:8805/push/1", "https://10.0.0.1/x"]) {
    const r = await call(e, "POST", "/push/subscriptions", { body: sub(endpoint) });
    assert.equal(r.status, 422, endpoint);
    assert.equal(r.json.reason, "push_endpoint_not_allowed");
  }
  for (const body of [{ endpoint: ENDPOINT }, { endpoint: ENDPOINT, keys: { p256dh: "short", auth: "x" } }, { endpoint: 5, keys: receiverKeys().sub }, { endpoint: ENDPOINT, keys: { p256dh: receiverKeys().sub.p256dh, auth: "AAAA" } }]) {
    const r = await call(e, "POST", "/push/subscriptions", { body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.reason, "invalid_subscription");
  }
  const loop = env({ ...(await pushEnv()), VERIFY_ALLOW_LOOPBACK: "1" });
  await call(loop, "POST", "/workspace/ensure");
  assert.equal((await call(loop, "POST", "/push/subscriptions", { body: sub("http://127.0.0.1:8805/push/1") })).status, 200, "loopback only in test mode");
});

test("subscriptions are per workspace and capped", async () => {
  const e = await ready({ WS_PUSH_SUBS_MAX: "2" });
  await call(e, "POST", "/workspace/ensure", { secret: S2 });
  const a = (await call(e, "POST", "/push/subscriptions", { body: sub(ENDPOINT + "1") })).json.subscription;
  await call(e, "POST", "/push/subscriptions", { body: sub(ENDPOINT + "2") });
  const third = await call(e, "POST", "/push/subscriptions", { body: sub(ENDPOINT + "3") });
  assert.equal(third.status, 409);
  assert.equal(third.json.reason, "too_many_subscriptions");
  assert.equal((await call(e, "GET", "/push/subscriptions", { secret: S2 })).json.subscriptions.length, 0);
  assert.equal((await call(e, "DELETE", `/push/subscriptions/${a.id}`, { secret: S2 })).status, 404);
  assert.equal((await call(e, "DELETE", `/push/subscriptions/${a.id}`)).status, 200);
  assert.equal((await call(e, "GET", "/push/subscriptions")).json.subscriptions.length, 1);
});

test("the key route is public and 503 without secrets", async () => {
  const e = await ready();
  const r = await callWorker(worker, e, "GET", "/push/key");
  assert.equal(r.status, 200);
  assert.equal(r.json.publicKey, e.VAPID_PUBLIC_KEY);
  const none = env();
  const n = await callWorker(worker, none, "GET", "/push/key");
  assert.equal(n.status, 503);
  assert.equal(n.json.reason, "push_unavailable");
  await callWorker(worker, none, "POST", "/workspace/ensure", { secret: S1 });
  assert.equal((await call(none, "POST", "/push/subscriptions", { body: sub() })).json.reason, "push_unavailable");
});

test("a test push goes to this workspace's subscriptions; a gone one is removed", async () => {
  const e = await ready();
  await call(e, "POST", "/push/subscriptions", { body: sub(ENDPOINT + "ok") });
  await call(e, "POST", "/push/subscriptions", { body: sub(ENDPOINT + "gone") });
  const realFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url) => (sent.push(String(url)), new Response("", { status: String(url).endsWith("gone") ? 410 : 201 }));
  try {
    const r = await call(e, "POST", "/push/test");
    assert.deepEqual(r.json, { ok: true, sent: 1, failed: 1 });
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(sent.sort(), [ENDPOINT + "gone", ENDPOINT + "ok"]);
  assert.equal((await call(e, "GET", "/push/subscriptions")).json.subscriptions.length, 1);
});

test("forgetting the workspace removes its subscriptions", async () => {
  const e = await ready();
  await call(e, "POST", "/push/subscriptions", { body: sub() });
  await call(e, "POST", "/workspace/forget");
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").first()).n), 0);
});
