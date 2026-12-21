// The instant alert: when a shop's public feed changes, the shop tells W3GENT at once, so W3GENT reads
// the feed now instead of at its next minute's check. The ping holds only the feed's address. It is
// sent after the change is saved, in the background (the owner's click doesn't wait for W3GENT), and a
// refused change or a W3GENT that is down changes nothing for the shop.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { voltEnv, mendEnv, KEY, tomorrowIST } from "./helpers.mjs";

const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));
const VOLT = { SITE_ORIGIN: "https://voltparts-agentic.vercel.app" };
const MEND = { SITE_ORIGIN: "https://mendwell-agentic.vercel.app" };

async function send(env, method, path, body, { fail = false } = {}) {
  const pings = [];
  globalThis.fetch = async (url, init) => {
    pings.push({ url: String(url), method: init?.method, body: init?.body });
    if (fail) throw new TypeError("network down");
    return new Response('{"ok":true}', { status: 200 });
  };
  const waits = [];
  const init = { method, headers: { "x-demo-auth": KEY, "x-client-ip": "203.0.113.9", ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) };
  const res = await worker.fetch(new Request("https://worker.test" + path, init), env, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { res, json: await res.json(), pings };
}

test("a demo owner's restock tells W3GENT which feed changed", async () => {
  const r = await send(voltEnv(VOLT), "POST", "/api/demo-owner/stock", { sku: "SCR-PXL7A-01", stock: 5 });
  assert.equal(r.json.ok, true);
  assert.deepEqual(r.pings, [{ url: "https://w3gent.vercel.app/api/public/changed", method: "POST", body: '{"feed":"https://voltparts-agentic.vercel.app/api/public/availability.json"}' }]);
});

test("a reservation tells W3GENT too", async () => {
  const env = voltEnv(VOLT);
  const quote = await send(env, "GET", "/api/quote?sku=BAT-PXL7A-01&quantity=1");
  assert.equal(quote.pings.length, 0, "a quote changes nothing");
  const r = await send(env, "POST", "/api/reservations", { contactName: "Test Person", contactEmail: "test@example.com", sku: "BAT-PXL7A-01", quantity: 1, expectedRevision: quote.json.expectedRevision, idempotencyKey: "resv-00000001" });
  assert.equal(r.json.ok, true, JSON.stringify(r.json));
  assert.equal(r.pings.length, 1);
});

test("a Mendwell booking tells W3GENT its slots feed changed", async () => {
  const body = { contactName: "Test Person", contactEmail: "test@example.com", serviceId: "battery", device: "Google Pixel 7a", date: tomorrowIST(), time: "11:00", idempotencyKey: "appt-00000009" };
  const r = await send(mendEnv(MEND), "POST", "/api/appointments", body);
  assert.equal(r.json.ok, true, JSON.stringify(r.json));
  assert.deepEqual(r.pings.map((p) => p.body), ['{"feed":"https://mendwell-agentic.vercel.app/api/public/slots.json"}']);
});

test("a refused change, a read, or a site with no address of its own sends nothing", async () => {
  assert.equal((await send(voltEnv(VOLT), "POST", "/api/demo-owner/stock", { sku: "SCR-PXL7A-01", stock: 100 })).pings.length, 0);
  assert.equal((await send(voltEnv(VOLT), "GET", "/api/public/availability.json")).pings.length, 0);
  assert.equal((await send(voltEnv(), "POST", "/api/demo-owner/stock", { sku: "SCR-PXL7A-01", stock: 5 })).pings.length, 0);
});

test("W3GENT being down changes nothing for the shop", async () => {
  const r = await send(voltEnv(VOLT), "POST", "/api/demo-owner/stock", { sku: "SCR-PXL7A-01", stock: 4 }, { fail: true });
  assert.equal(r.res.status, 200);
  assert.equal(r.json.stock, 4);
});
