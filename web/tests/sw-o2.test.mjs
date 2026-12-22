// O2 Task 8 (D1 Task 8): the service worker caches only the offline shell, answers only /app
// navigations (network first, offline page as the fallback), never API requests; notifications
// renotify with their tag; inbox, receipts and owner-alert URLs open, others fall back to the inbox.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ORIGIN = "https://w3gent.vercel.app";
function loadSw({ network = "ok" } = {}) {
  const listeners = {};
  const shown = [];
  const opened = [];
  const stores = new Map([["old-cache", new Map()], ["w3gent-shell-v1", new Map()]]);
  const caches = {
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const m = stores.get(name);
      return { addAll: async (urls) => urls.forEach((u) => m.set(u, new Response("cached " + u))), put: async (u, r) => m.set(u, r) };
    },
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (u) => {
      for (const m of stores.values()) if (m.has(u)) return m.get(u).clone(); // a real cache gives a fresh copy each time
      return undefined;
    },
  };
  const fetched = [];
  const fetchImpl = async (req) => {
    fetched.push(req.url);
    if (network === "down") throw new TypeError("offline");
    return new Response("live");
  };
  const clients = { matchAll: async () => [], openWindow: async (url) => opened.push(url), claim: async () => {} };
  const self = { location: { origin: ORIGIN }, addEventListener: (type, fn) => (listeners[type] = fn), registration: { showNotification: async (title, options) => shown.push({ title, options }) }, clients, skipWaiting: async () => {} };
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, clients, caches, fetch: fetchImpl, URL, Response });
  return { listeners, shown, opened, stores, fetched };
}
const ev = (extra) => {
  const waits = [];
  let responded = null;
  return { e: { waitUntil: (p) => waits.push(p), respondWith: (p) => (responded = p), ...extra }, done: () => Promise.all(waits), responded: () => responded };
};
const nav = (path, mode = "navigate") => ({ request: { url: ORIGIN + path, mode, method: "GET" } });

test("the service worker caches only the shell", async () => {
  const sw = loadSw();
  const install = ev({});
  sw.listeners.install(install.e);
  await install.done();
  assert.deepEqual([...sw.stores.get("w3gent-shell-v1").keys()].sort(), ["/brand/icon-192.png", "/offline.html"]);
  const activate = ev({});
  sw.listeners.activate(activate.e);
  await activate.done();
  assert.deepEqual([...sw.stores.keys()], ["w3gent-shell-v1"], "activate deletes every other cache");
});

test("it answers only Dashboard (/) and /app navigations, and falls back to the offline page", async () => {
  const sw = loadSw({ network: "down" });
  const install = ev({});
  sw.listeners.install(install.e);
  await install.done();
  for (const path of ["/app/inbox", "/"]) {
    const page = ev(nav(path));
    sw.listeners.fetch(page.e);
    assert.equal(await (await page.responded()).text(), "cached /offline.html", path);
  }
  for (const other of [nav("/about"), nav("/embed/abc"), nav("/app/inbox", "cors"), { request: { url: "https://elsewhere.example/app/x", mode: "navigate", method: "GET" } }]) {
    const x = ev(other);
    sw.listeners.fetch(x.e);
    assert.equal(x.responded(), null, other.request.url + " " + other.request.mode);
  }
  const live = loadSw();
  const ok = ev(nav("/app/s/site_aaaaaaaaaaaa"));
  live.listeners.fetch(ok.e);
  assert.equal(await (await ok.responded()).text(), "live", "network first");
});

test("it never answers API requests", async () => {
  const sw = loadSw();
  for (const path of ["/api/inbox", "/api/receipts"]) {
    for (const mode of ["cors", "same-origin", "navigate"]) {
      const x = ev(nav(path, mode));
      sw.listeners.fetch(x.e);
      assert.equal(x.responded(), null, path + " " + mode);
    }
  }
});

test("a notification uses renotify with its tag", async () => {
  const sw = loadSw();
  const x = ev({ data: { json: () => ({ title: "t", body: "b", url: "/app/inbox", tag: "watch-wat_aaaaaaaaaaaa" }) } });
  sw.listeners.push(x.e);
  await x.done();
  assert.equal(sw.shown[0].options.tag, "watch-wat_aaaaaaaaaaaa");
  assert.equal(sw.shown[0].options.renotify, true);
});

test("inbox, receipts and owner-alert URLs are allowed, others fall back to the inbox", async () => {
  const sw = loadSw();
  const cases = [
    ["/app/inbox", ORIGIN + "/app/inbox"],
    ["/app/receipts", ORIGIN + "/app/receipts"],
    ["/app/s/site_aaaaaaaaaaaa", ORIGIN + "/app/s/site_aaaaaaaaaaaa"],
    ["/app/s/site_x", ORIGIN + "/app/inbox"],
    ["/app/settings", ORIGIN + "/app/inbox"],
    ["https://evil.test/app/inbox", ORIGIN + "/app/inbox"],
  ];
  for (const [url, expect] of cases) {
    const push = ev({ data: { json: () => ({ title: "x", url }) } });
    sw.listeners.push(push.e);
    await push.done();
    const shown = sw.shown.at(-1);
    const click = ev({ notification: { data: shown.options.data, close() {} } });
    sw.listeners.notificationclick(click.e);
    await click.done();
    assert.equal(sw.opened.at(-1), expect, url);
  }
});
