// O2 Task 5 (D1 Tasks 3 and 4), site side: each window's success result carries a same-origin
// receipt check link, receipts/check is a read route, and the admin renders who's waiting.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ReservePart } from "../voltparts/public/bridge/reserve-part-window.js";
import { BookAppointment } from "../mendwell/public/bridge/book-appointment-window.js";
import { renderDemand } from "../shared/public/admin-core.js";

const file = (p) => readFileSync(fileURLToPath(new URL("../" + p, import.meta.url)), "utf8");
const realLocation = globalThis.location;
afterEach(() => {
  globalThis.location = realLocation;
});

function routes(map) {
  return async (url) => {
    const u = String(url);
    const key = Object.keys(map).find((k) => u.startsWith(k));
    return new Response(JSON.stringify(map[key] ?? { ok: false }), { headers: { "content-type": "application/json" } });
  };
}
const mem = () => {
  const m = new Map();
  return { setItem: (k, v) => m.set(k, String(v)), getItem: (k) => m.get(k) ?? null };
};
async function run(Write, args, fetchMap) {
  const forms = [];
  const pending = Write.start(args, {}, { fetchImpl: routes(fetchMap), render: (spec, handlers) => forms.push({ spec, handlers }), holdMs: 0, storage: mem() });
  await new Promise((r) => setTimeout(r, 0));
  await forms[0].handlers.onConfirm({ contactName: "Asha Rao", contactEmail: "asha@example.com" });
  return pending;
}

test("the window's success result carries a same-origin verifyUrl, and never the proof", async () => {
  globalThis.location = { origin: "https://voltparts-agentic.vercel.app" };
  const quoteOk = { ok: true, sku: "BAT-PXL7A-01", name: "Pixel 7a replacement battery", quantity: 1, unitPrice: 1250, total: 1250, currency: "INR", expectedRevision: 3, available: 6 };
  const reserved = { ok: true, reference: "VP-1A2B3C4D", proof: "secretproof123", check: "0123456789abcdef0123456789abcdef", sku: "BAT-PXL7A-01", quantity: 1, total: 1250, currency: "INR", status: "reserved", demo: true };
  const r = await run(ReservePart, { sku: "BAT-PXL7A-01", quantity: 1 }, { "/api/quote": quoteOk, "/api/reservations": reserved });
  assert.equal(r.verifyUrl, "https://voltparts-agentic.vercel.app/api/receipts/check?reference=VP-1A2B3C4D&check=0123456789abcdef0123456789abcdef");
  assert.ok(!JSON.stringify(r).includes("secretproof123"));
  globalThis.location = { origin: "https://mendwell-agentic.vercel.app" };
  const slots = { ok: true, slots: [{ time: "14:00", available: true }] };
  const estimate = { ok: true, service: { id: "battery", name: "Battery replacement" }, device: { id: "PXL7A", name: "Google Pixel 7a" }, estimatedLabor: 549 };
  const booked = { ok: true, reference: "MW-9F8E7D6C", proof: "mwproof456", check: "fedcba9876543210fedcba9876543210", status: "confirmed", serviceId: "battery", slotAt: "2026-12-01T14:00:00" };
  const b = await run(BookAppointment, { serviceId: "battery", device: "Google Pixel 7a", date: "2026-12-01", time: "14:00" }, { "/api/slots": slots, "/api/estimate": estimate, "/api/appointments": booked });
  assert.equal(b.verifyUrl, "https://mendwell-agentic.vercel.app/api/receipts/check?reference=MW-9F8E7D6C&check=fedcba9876543210fedcba9876543210");
  assert.ok(!JSON.stringify(b).includes("mwproof456"));
});

test("receipts/check is a read route on both sites, and admin demand is a GET admin route", () => {
  for (const site of ["voltparts", "mendwell"]) {
    assert.match(file(`${site}/api/index.js`), /'receipts\/check'/, site);
    assert.match(file(`${site}/api/admin.js`), /demand: "GET"/, site);
  }
});

test("both network files tell the agent not to repeat the verifyUrl", () => {
  for (const f of ["voltparts/public/parts_supply.hocon", "mendwell/public/repair_service.hocon"]) assert.match(file(f), /The verifyUrl in a receipt is for the visitor's records; don't repeat it in chat\./, f);
});

const demand = (items, hiddenItems = 0) => ({ ok: true, configured: true, demand: { ok: true, origin: "https://voltparts-agentic.vercel.app", generatedAt: "2026-12-01T00:00:00.000Z", minGroup: 3, items, hiddenItems } });

test("the admin panel renders counts, fewer than 3 and both empty states", () => {
  const html = renderDemand(
    demand([
      {
        actionName: "get_part_availability",
        item: "BAT-1",
        watching: 7,
        joinedToday: null,
        conditions: [{ field: "stock", op: "gt", value: 0, watching: 5 }],
        otherConditions: null,
        startedFrom: [{ host: "w3gent.vercel.app", watching: 4 }, { host: "mendwell-agentic.vercel.app", watching: 3 }],
      },
    ]),
  );
  assert.match(html, /<h2>Who's waiting on W3GENT<\/h2>/);
  assert.match(html, /BAT-1 · 7 watching · fewer than 3 joined today/);
  assert.match(html, /stock &gt; 0 · 5/);
  assert.match(html, /Other conditions · fewer than 3/);
  assert.match(html, /Started from: W3GENT 4 · mendwell-agentic.vercel.app 3/);
  assert.match(renderDemand(demand([], 0)), /No one watches this site's items on W3GENT yet\./);
  assert.match(renderDemand(demand([], 2)), /No item has 3 or more watchers yet\./);
  assert.match(renderDemand({ ok: true, configured: false }), /Not connected\. On W3GENT, verify this site, open it and create a demand key, then set it as this backend's W3GENT_DEMAND_KEY secret\./);
  assert.match(renderDemand({ ok: false, reason: "W3GENT refused this key. Create a new one on W3GENT." }), /W3GENT refused this key/);
  assert.match(renderDemand(demand([{ actionName: "a", item: "<b>x", watching: 3, joinedToday: 3, conditions: [], otherConditions: 0, startedFrom: [] }])), /&lt;b&gt;x · 3 watching · 3 joined today/);
});
