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
