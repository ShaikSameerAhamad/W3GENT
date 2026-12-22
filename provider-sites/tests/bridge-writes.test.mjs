// Shared bookings: each site's bridge shares one write that runs in the site's own window.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerActions as voltBridge } from "../voltparts/public/bridge/bridge-actions.js";
import { registerActions as mendBridge } from "../mendwell/public/bridge/bridge-actions.js";
import { PARTNER_WRITE_ORIGINS as VOLT_CALLERS } from "../voltparts/public/bridge/callers.js";
import { PARTNER_WRITE_ORIGINS as MEND_CALLERS } from "../mendwell/public/bridge/callers.js";
import { ReservePart } from "../voltparts/public/bridge/reserve-part-window.js";
import { BookAppointment } from "../mendwell/public/bridge/book-appointment-window.js";

const manifest = (site) => JSON.parse(readFileSync(fileURLToPath(new URL(`../${site}/public/agent-manifest.json`, import.meta.url)), "utf8"));
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });

function routes(map) {
  const calls = [];
  const impl = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
    const key = Object.keys(map).find((k) => u.startsWith(k));
    const value = typeof map[key] === "function" ? await map[key](u, init) : map[key];
    if (value instanceof Error) throw value;
    return new Response(JSON.stringify(value ?? { ok: false, reason: "no route" }), { headers: { "content-type": "application/json" } });
  };
  return { calls, impl };
}

const quoteOk = { ok: true, sku: "BAT-PXL7A-01", name: "Pixel 7a replacement battery", quantity: 1, unitPrice: 1250, total: 1250, currency: "INR", expectedRevision: 3, available: 6 };
const reserved = { ok: true, reference: "VP-1A2B3C4D", proof: "secretproof123", sku: "BAT-PXL7A-01", quantity: 1, total: 1250, currency: "INR", status: "reserved", demo: true };
const details = { contactName: "Asha Rao", contactEmail: "asha@example.com" };

function fakeRender() {
  const seen = { forms: [] };
  const render = (spec, handlers) => { seen.forms.push({ spec, handlers }); };
  return { seen, render };
}

async function registered(bridge, fetchMap) {
  globalThis.fetch = routes(fetchMap).impl;
  const defs = [];
  await bridge({ register: (d) => defs.push(d) });
  return defs;
}

test("bridge registers reserve_part as an irreversible window write for exact partner origins", async () => {
  const defs = await registered(voltBridge, { "/api/catalog": { ok: true, parts: [{ sku: "BAT-PXL7A-01" }, { sku: "SCR-PXL7A-01" }] } });
  const write = defs.find((d) => d.name === "reserve_part");
  assert.equal(write.effect, "irreversible");
  assert.equal(write.availability, "bridge");
  assert.equal(write.confirmsInWindow, true);
  assert.deepEqual(write.callerOrigins, VOLT_CALLERS);
  assert.deepEqual(VOLT_CALLERS, ["https://mendwell-agentic.vercel.app", "https://w3gent.vercel.app"]);
  assert.ok(!write.callerOrigins.includes("*"));
  assert.equal(write.inputSchema.properties.sku.enum, undefined, "no live-catalog enum: registration must not need the network");
  assert.deepEqual(write.inputSchema.required, ["sku", "quantity"]);
  assert.ok(!JSON.stringify(write.inputSchema).match(/email|name|phone/i));
});

test("bridge registers book_appointment the same way on Mendwell", async () => {
  const defs = await registered(mendBridge, { "/api/services": { ok: true, services: [{ id: "screen" }, { id: "battery" }] } });
  const write = defs.find((d) => d.name === "book_appointment");
  assert.equal(write.effect, "irreversible");
  assert.equal(write.confirmsInWindow, true);
  assert.deepEqual(write.callerOrigins, MEND_CALLERS);
  assert.deepEqual(MEND_CALLERS, ["https://voltparts-agentic.vercel.app", "https://w3gent.vercel.app"]);
  assert.deepEqual(write.inputSchema.properties.time.enum, ["09:30", "11:00", "14:00", "16:30"]);
});

// Live widgets, 22 Dec: a caller can only offer the services as a list if the bridge names them.
test("Mendwell's bridge lists its four services on every action that takes one, with no network", async () => {
  const SERVICES = ["screen", "battery", "charging", "diagnostic"];
  const defs = await registered(mendBridge, {});
  for (const name of ["get_labor_quote", "get_open_slots", "book_appointment"]) {
    assert.deepEqual(defs.find((d) => d.name === name).inputSchema.properties.serviceId.enum, SERVICES, name);
  }
  const page = readFileSync(fileURLToPath(new URL("../mendwell/public/site-actions.js", import.meta.url)), "utf8");
  assert.ok(page.includes("enum:['screen','battery','charging','diagnostic']"), "the page's own tools use the same list");
});

test("reads keep callerOrigins ['*'] and every bridge action is in agentTools", async () => {
  for (const [site, bridge, map] of [
    ["voltparts", voltBridge, { "/api/catalog": { ok: true, parts: [] } }],
    ["mendwell", mendBridge, { "/api/services": { ok: true, services: [] } }],
  ]) {
    const defs = await registered(bridge, map);
    for (const d of defs.filter((x) => x.effect === "read")) assert.deepEqual(d.callerOrigins, ["*"], d.name);
    const tools = manifest(site).actions.agentTools;
    for (const d of defs) assert.ok(tools.includes(d.name), `${site}: ${d.name} not in agentTools`);
  }
});

test("registerActions is synchronous and makes no request, so every caller's bridge sees the write", () => {
  for (const bridge of [voltBridge, mendBridge]) {
    const f = routes({});
    globalThis.fetch = f.impl;
    const defs = [];
    const returned = bridge({ register: (d) => defs.push(d) });
    assert.ok(!(returned instanceof Promise), "registerActions returned a promise");
    assert.ok(defs.some((d) => d.effect === "irreversible"), "the write was not registered synchronously");
    assert.equal(f.calls.length, 0);
  }
});

test("a quote refusal returns the reason and renders no form", async () => {
  const f = routes({ "/api/quote": { ok: false, reason: "Only 0 available. No reservation was made.", available: 0 } });
  const { seen, render } = fakeRender();
  const r = await ReservePart.start({ sku: "SCR-PXL7A-01", quantity: 1 }, { callerOrigin: "https://mendwell-agentic.vercel.app" }, opts(f, render));
  assert.deepEqual(r, { ok: false, reason: "Only 0 available. No reservation was made." });
  assert.equal(seen.forms.length, 0);
});

test("the form shows the part, quantity, total and that no payment is collected", async () => {
  const f = routes({ "/api/quote": quoteOk });
  const { seen, render } = fakeRender();
  ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, { callerOrigin: "https://mendwell-agentic.vercel.app" }, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  const spec = seen.forms[0].spec;
  assert.equal(spec.confirmLabel, "Reserve part");
  assert.deepEqual(spec.lines, ["Part: Pixel 7a replacement battery", "SKU: BAT-PXL7A-01", "Quantity: 1", "Total: ₹1,250", "No payment is collected."]);
  assert.match(spec.intro, /mendwell-agentic\.vercel\.app/);
});

test("Cancel resolves ok:false and posts nothing", async () => {
  const f = routes({ "/api/quote": quoteOk });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  seen.forms[0].handlers.onCancel();
  const r = await pending;
  assert.equal(r.ok, false);
  assert.match(r.reason, /cancelled/i);
  assert.equal(f.calls.filter((c) => c.method === "POST").length, 0);
});

test("submit posts once with the quote revision; a double submit posts once", async () => {
  let release;
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": () => new Promise((r) => { release = () => r(reserved); }) });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  const { onConfirm } = seen.forms[0].handlers;
  const first = onConfirm(details);
  const second = await onConfirm(details);
  assert.equal(second.ok, false);
  await new Promise((r) => setTimeout(r, 0));
  release();
  const shown = await first;
  const result = await pending;
  const posts = f.calls.filter((c) => c.method === "POST");
  assert.equal(posts.length, 1);
  assert.deepEqual({ ...posts[0].body, idempotencyKey: "x" }, { ...details, sku: "BAT-PXL7A-01", quantity: 1, expectedRevision: 3, idempotencyKey: "x" });
  assert.match(posts[0].body.idempotencyKey, /^[-a-zA-Z0-9_]{10,120}$/);
  assert.equal(result.ok, true);
  assert.equal(result.reference, "VP-1A2B3C4D");
  assert.ok(shown.ok);
  assert.ok(shown.receiptUrl.includes("proof=secretproof123"), "the visitor's window links their receipt");
});

test("result has no contact details or proof", async () => {
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": reserved });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  await seen.forms[0].handlers.onConfirm(details);
  const text = JSON.stringify(await pending);
  for (const secret of ["Asha", "asha@example.com", "secretproof123"]) assert.ok(!text.includes(secret), secret);
});

test("a server refusal keeps the form open with the reason; the retry reuses the request key", async () => {
  let n = 0;
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": () => (++n === 1 ? { ok: false, reason: "Enter a valid name and email in the supplier-owned form." } : reserved) });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  const first = await seen.forms[0].handlers.onConfirm(details);
  assert.equal(first.ok, false);
  assert.equal(first.errors.request, "Enter a valid name and email in the supplier-owned form.");
  await seen.forms[0].handlers.onConfirm(details);
  const posts = f.calls.filter((c) => c.method === "POST");
  assert.equal(posts[0].body.idempotencyKey, posts[1].body.idempotencyKey);
  assert.equal((await pending).ok, true);
});

test("a network failure after sending reports an unknown outcome and never retries", async () => {
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": new Error("socket hang up") });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  await seen.forms[0].handlers.onConfirm(details);
  const r = await pending;
  assert.deepEqual(r, { ok: false, outcome: "unknown", reason: "We could not confirm the result. Do not retry; check the receipt link or ask the site." });
  assert.equal(f.calls.filter((c) => c.method === "POST").length, 1);
});

test("Mendwell: an unavailable slot is refused before any form; a booking returns only reference and summary", async () => {
  const slots = { ok: true, slots: [{ time: "11:00", available: false }, { time: "14:00", available: true }] };
  const estimate = { ok: true, service: { id: "battery", name: "Battery replacement" }, device: { id: "PXL7A", name: "Google Pixel 7a" }, estimatedLabor: 549 };
  const booked = { ok: true, reference: "MW-9F8E7D6C", proof: "mwproof456", status: "confirmed", serviceId: "battery", slotAt: "2026-12-01T14:00:00" };
  const f = routes({ "/api/slots": slots, "/api/estimate": estimate, "/api/appointments": booked });
  const { seen, render } = fakeRender();
  const refused = await BookAppointment.start({ serviceId: "battery", device: "Google Pixel 7a", date: "2026-12-01", time: "11:00" }, {}, opts(f, render));
  assert.deepEqual(refused, { ok: false, reason: "That time is no longer available. Ask Mendwell for open slots." });
  assert.equal(seen.forms.length, 0);
  const pending = BookAppointment.start({ serviceId: "battery", device: "Google Pixel 7a", date: "2026-12-01", time: "14:00" }, {}, opts(f, render));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(seen.forms[0].spec.confirmLabel, "Book appointment");
  assert.deepEqual(seen.forms[0].spec.lines, ["Service: Battery replacement", "Device: Google Pixel 7a", "Date: 2026-12-01", "Time: 14:00 IST", "Labor: ₹549", "Parts are not included."]);
  await seen.forms[0].handlers.onConfirm(details);
  const r = await pending;
  assert.equal(r.reference, "MW-9F8E7D6C");
  assert.equal(r.status, "confirmed");
  for (const secret of ["Asha", "asha@example.com", "mwproof456"]) assert.ok(!JSON.stringify(r).includes(secret));
});

function memStorage() {
  const map = new Map();
  return { map, setItem: (k, v) => map.set(k, String(v)), getItem: (k) => map.get(k) ?? null };
}
function opts(f, render, extra = {}) {
  return { fetchImpl: f.impl, render, holdMs: 0, storage: memStorage(), ...extra };
}

test("after a booking the window stays on the receipt until the visitor closes it, and saves it", async () => {
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": reserved });
  const { seen, render } = fakeRender();
  const storage = memStorage();
  let settled = false;
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render, { holdMs: 60000, storage })).then((r) => { settled = true; return r; });
  await new Promise((r) => setTimeout(r, 0));
  const shown = await seen.forms[0].handlers.onConfirm(details);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(settled, false, "the result came back before the visitor saw the receipt, so the runtime would close the window");
  assert.equal(JSON.parse(storage.getItem("demo-receipt-VP-1A2B3C4D")).proof, "secretproof123");
  shown.close();
  assert.equal((await pending).reference, "VP-1A2B3C4D");
});

test("the receipt view closes by itself before the runtime's 3-minute limit", async () => {
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": reserved });
  const { seen, render } = fakeRender();
  const pending = ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, {}, opts(f, render, { holdMs: 20 }));
  await new Promise((r) => setTimeout(r, 0));
  await seen.forms[0].handlers.onConfirm(details);
  assert.equal((await pending).ok, true);
});

test("each window is themed as its own site, and the receipt knows how long it stays open", async () => {
  const f = routes({ "/api/quote": quoteOk, "/api/reservations": reserved });
  const { seen, render } = fakeRender();
  ReservePart.start({ sku: "BAT-PXL7A-01", quantity: 1 }, { callerOrigin: "https://mendwell-agentic.vercel.app" }, opts(f, render, { holdMs: 15000 }));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(seen.forms[0].spec.theme, "parts");
  assert.equal(seen.forms[0].spec.requestedBy, "mendwell-agentic.vercel.app");
  const shown = await seen.forms[0].handlers.onConfirm(details);
  assert.equal(shown.holdMs, 15000);
  shown.close();
  const slots = { ok: true, slots: [{ time: "14:00", available: true }] };
  const estimate = { ok: true, service: { id: "battery", name: "Battery replacement" }, device: { id: "PXL7A", name: "Google Pixel 7a" }, estimatedLabor: 549 };
  const g = routes({ "/api/slots": slots, "/api/estimate": estimate });
  const m = fakeRender();
  BookAppointment.start({ serviceId: "battery", device: "Google Pixel 7a", date: "2026-12-01", time: "14:00" }, { callerOrigin: "https://voltparts-agentic.vercel.app" }, opts(g, m.render));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(m.seen.forms[0].spec.theme, "repair");
  assert.equal(m.seen.forms[0].spec.requestedBy, "voltparts-agentic.vercel.app");
});
