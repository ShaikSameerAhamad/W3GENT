import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// Load public/sw.js as a service worker would, with a fake `self`.
function loadSw() {
  const listeners = {};
  const shown = [];
  const opened = [];
  const clients = { matchAll: async () => [], openWindow: async (url) => opened.push(url) };
  const self = {
    location: { origin: "https://w3gent.vercel.app" },
    addEventListener: (type, fn) => (listeners[type] = fn),
    registration: { showNotification: async (title, options) => shown.push({ title, options }) },
    clients,
  };
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, clients, URL });
  return { listeners, shown, opened };
}
function event(extra) {
  const waits = [];
  return { e: { waitUntil: (p) => waits.push(p), ...extra }, done: () => Promise.all(waits) };
}

test("a push shows the payload's title and body with the watch tag", async () => {
  const sw = loadSw();
  const payload = {
    title: "VoltParts: BAT-PXL7A-01 stock > 0",
    body: "stock is now 3 (seen 10:00 UTC). Nothing is reserved; open to recheck and decide.",
    url: "/app/watches/wat_aaaaaaaaaaaa/event/wev_bbbbbbbbbbbb",
    tag: "wat_aaaaaaaaaaaa",
  };
  const ev = event({ data: { json: () => payload } });
  sw.listeners.push(ev.e);
  await ev.done();
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].title, payload.title);
  assert.equal(sw.shown[0].options.body, payload.body);
  assert.equal(sw.shown[0].options.tag, payload.tag);
  assert.equal(sw.shown[0].options.data.url, payload.url);
  const bad = event({
    data: {
      json: () => {
        throw new Error("not json");
      },
    },
  });
  sw.listeners.push(bad.e);
  await bad.done();
  assert.equal(sw.shown[1].title, "W3GENT", "a broken payload still shows something honest");
});

test("a click opens only same-origin watch URLs", async () => {
  const sw = loadSw();
  const cases = [
    ["/app/watches/wat_aaaaaaaaaaaa/event/wev_bbbbbbbbbbbb", "https://w3gent.vercel.app/app/watches/wat_aaaaaaaaaaaa/event/wev_bbbbbbbbbbbb"],
    ["/app/watches", "https://w3gent.vercel.app/app/watches"],
    ["/app/waits/wat_aaaaaaaaaaaa/alert/wev_bbbbbbbbbbbb", "https://w3gent.vercel.app/app/waits/wat_aaaaaaaaaaaa/alert/wev_bbbbbbbbbbbb"],
    ["/app/waits", "https://w3gent.vercel.app/app/waits"],
    ["/app/waitsx", null],
    ["https://evil.test/app/watches/x", null],
    ["//evil.test/app/watches/x", null],
    ["/app/settings", null],
    ["/app/watchesx", null],
    ["javascript:alert(1)", null],
  ];
  for (const [url, expect] of cases) {
    const before = sw.opened.length;
    const ev = event({ notification: { data: { url }, close() {} } });
    sw.listeners.notificationclick(ev.e);
    await ev.done();
    assert.equal(sw.opened.length - before, expect ? 1 : 0, url);
    if (expect) assert.equal(sw.opened.at(-1), expect);
  }
});

// Plan 6 final review: an open but uncontrolled tab must not swallow the click, and no other
// W3GENT tab is navigated away from what it shows.
function loadSwWith(clientsList) {
  const listeners = {};
  const opened = [];
  const focused = [];
  const clients = {
    matchAll: async () => clientsList,
    openWindow: async (url) => opened.push(url),
    claim: async () => {},
  };
  const self = { location: { origin: "https://w3gent.vercel.app" }, addEventListener: (t, fn) => (listeners[t] = fn), registration: { showNotification: async () => {} }, clients };
  for (const c of clientsList) c.focus = async () => (focused.push(c.url), c);
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, clients, URL });
  return { listeners, opened, focused };
}
const URL_A = "/app/watches/wat_aaaaaaaaaaaa/event/wev_bbbbbbbbbbbb";

test("a click with only other or uncontrolled W3GENT tabs open opens a new window", async () => {
  const navigated = [];
  const other = { url: "https://w3gent.vercel.app/app/settings", navigate: async (u) => { navigated.push(u); throw new TypeError("not controlled"); } };
  const sw = loadSwWith([other]);
  const ev = event({ notification: { data: { url: URL_A }, close() {} } });
  sw.listeners.notificationclick(ev.e);
  await ev.done();
  assert.deepEqual(sw.opened, ["https://w3gent.vercel.app" + URL_A]);
  assert.deepEqual(navigated, [], "the Settings tab is left alone");
});

test("a click focuses a tab already showing that alert", async () => {
  const same = { url: "https://w3gent.vercel.app" + URL_A, navigate: async () => { throw new Error("should not navigate"); } };
  const sw = loadSwWith([same]);
  const ev = event({ notification: { data: { url: URL_A }, close() {} } });
  sw.listeners.notificationclick(ev.e);
  await ev.done();
  assert.deepEqual(sw.focused, [same.url]);
  assert.deepEqual(sw.opened, []);
});

test("the service worker takes control of open tabs when it activates", async () => {
  let claimed = false;
  const listeners = {};
  const clients = { matchAll: async () => [], openWindow: async () => {}, claim: async () => { claimed = true; } };
  const self = { location: { origin: "https://w3gent.vercel.app" }, addEventListener: (t, fn) => (listeners[t] = fn), registration: {}, clients };
  // O2: activate also drops old caches before claiming (sw-o2.test.mjs covers that part).
  const caches = { keys: async () => [], delete: async () => true };
  vm.runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), { self, clients, URL, caches });
  const ev = event({});
  listeners.activate(ev.e);
  await ev.done();
  assert.equal(claimed, true);
});
