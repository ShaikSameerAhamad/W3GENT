import { test } from "node:test";
import assert from "node:assert/strict";
import { pushSupport, subscribe, unsubscribe, urlBase64ToUint8Array, STORE } from "../src/lib/agentic/push-client.js";

const KEY = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";

// A fake browser: Notification, a service worker registration with a push manager, localStorage.
function fakeWin({ permission = "default", answer = "granted", supported = true } = {}) {
  const log = [];
  const store = new Map();
  let current = null;
  const pushManager = {
    async subscribe(opts) {
      log.push({ subscribe: opts });
      current = {
        endpoint: "https://fcm.googleapis.com/fcm/send/xyz",
        toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/xyz", keys: { p256dh: "P", auth: "A" } }),
        unsubscribe: async () => {
          current = null;
          log.push({ unsubscribed: true });
          return true;
        },
      };
      return current;
    },
    async getSubscription() {
      return current;
    },
  };
  const reg = { pushManager };
  const win = {
    Notification: supported ? { permission, requestPermission: async () => (log.push({ asked: true }), answer) } : undefined,
    PushManager: supported ? function () {} : undefined,
    navigator: supported ? { serviceWorker: { register: async (url) => (log.push({ register: url }), reg), ready: Promise.resolve(reg), getRegistration: async () => reg } } : {},
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
  };
  return { win, log, store };
}
function fakeFetch(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const r = routes[(init.method || "GET") + " " + url];
    return new Response(JSON.stringify(r ?? { ok: false }), { status: r ? 200 : 404 });
  };
  return { calls, fetchImpl };
}

test("pushSupport says what this browser can do", () => {
  assert.equal(pushSupport(fakeWin().win), "supported");
  assert.equal(pushSupport(fakeWin({ permission: "denied" }).win), "denied");
  assert.equal(pushSupport(fakeWin({ supported: false }).win), "unsupported");
});

test("subscribe asks permission, uses the server key and posts the subscription", async () => {
  const { win, log, store } = fakeWin();
  const f = fakeFetch({ "GET /api/push/key": { ok: true, publicKey: KEY }, "POST /api/push/subscriptions": { ok: true, subscription: { id: "psb_aaaaaaaaaaaa" } }, "DELETE /api/push/subscriptions/psb_aaaaaaaaaaaa": { ok: true } });
  const r = await subscribe({ win, fetchImpl: f.fetchImpl });
  assert.deepEqual(r, { ok: true, id: "psb_aaaaaaaaaaaa" });
  assert.deepEqual(log[0], { asked: true }, "permission is asked first, inside the click");
  assert.ok(log.some((l) => l.register === "/sw.js"));
  const sub = log.find((l) => l.subscribe).subscribe;
  assert.equal(sub.userVisibleOnly, true);
  assert.deepEqual([...sub.applicationServerKey], [...urlBase64ToUint8Array(KEY)]);
  const posted = f.calls.find((c) => c.url === "/api/push/subscriptions");
  assert.deepEqual(JSON.parse(posted.init.body), { endpoint: "https://fcm.googleapis.com/fcm/send/xyz", keys: { p256dh: "P", auth: "A" } });
  assert.equal(store.get(STORE), "psb_aaaaaaaaaaaa");
  const off = await unsubscribe({ win, fetchImpl: f.fetchImpl });
  assert.equal(off.ok, true);
  assert.ok(f.calls.some((c) => c.url === "/api/push/subscriptions/psb_aaaaaaaaaaaa" && c.init.method === "DELETE"));
  assert.ok(log.some((l) => l.unsubscribed));
  assert.equal(store.get(STORE), undefined);
});

test("a denied permission posts nothing", async () => {
  const { win } = fakeWin({ answer: "denied" });
  const f = fakeFetch({});
  assert.deepEqual(await subscribe({ win, fetchImpl: f.fetchImpl }), { ok: false, reason: "denied" });
  assert.equal(f.calls.length, 0);
  const noKey = fakeWin();
  assert.deepEqual(await subscribe({ win: noKey.win, fetchImpl: fakeFetch({}).fetchImpl }), { ok: false, reason: "push_unavailable" });
  assert.deepEqual(await subscribe({ win: fakeWin({ supported: false }).win, fetchImpl: fakeFetch({}).fetchImpl }), { ok: false, reason: "unsupported" });
});

test("urlBase64ToUint8Array decodes", () => {
  const b = urlBase64ToUint8Array(KEY);
  assert.equal(b.length, 65);
  assert.equal(b[0], 4);
  assert.deepEqual([...urlBase64ToUint8Array("AQID")], [1, 2, 3]);
});

// Plan 6 final review: "on" only when W3GENT's server still holds this browser's subscription.
test("pushState says off when the server no longer has the subscription", async () => {
  const { pushState } = await import("../src/lib/agentic/push-client.js");
  const { win } = fakeWin();
  const on = fakeFetch({ "GET /api/push/key": { ok: true, publicKey: KEY }, "POST /api/push/subscriptions": { ok: true, subscription: { id: "psb_aaaaaaaaaaaa" } }, "GET /api/push/subscriptions": { ok: true, subscriptions: [{ id: "psb_aaaaaaaaaaaa" }] } });
  await subscribe({ win, fetchImpl: on.fetchImpl });
  assert.equal(await pushState(win, { fetchImpl: on.fetchImpl }), "on");
  const gone = fakeFetch({ "GET /api/push/subscriptions": { ok: true, subscriptions: [] } });
  assert.equal(await pushState(win, { fetchImpl: gone.fetchImpl }), "off");
});

// Firefox: a permission prompt the person ignores leaves requestPermission pending for good.
// Starting a wait must not hang on it.
test("subscribeWithin gives up on an unanswered permission prompt", async () => {
  const { subscribeWithin } = await import("../src/lib/agentic/push-client.js");
  const win = { navigator: { serviceWorker: {} }, PushManager: function () {}, Notification: { permission: "default", requestPermission: () => new Promise(() => {}) } };
  const t0 = Date.now();
  const r = await subscribeWithin(50, { win, fetchImpl: async () => ({ ok: false, json: async () => null }) });
  assert.deepEqual(r, { ok: false, reason: "no_answer" });
  assert.ok(Date.now() - t0 < 1000);
});

test("starting a wait never awaits the notification prompt; the page bounds it", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (f) => readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
  assert.doesNotMatch(read("components/wait/SentenceBuilder.tsx"), /await subscribe\(/);
  assert.doesNotMatch(read("app/watch/page.tsx"), /await subscribe\(/);
});
