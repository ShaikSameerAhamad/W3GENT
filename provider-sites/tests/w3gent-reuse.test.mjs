// W3GENT reuse (additive provider changes, design §7.12.1–2): W3GENT is an allowed caller and
// peer; each site publishes its reuse declaration; a write from a W3GENT embed names the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PARTNER_WRITE_ORIGINS as VOLT_CALLERS } from "../voltparts/public/bridge/callers.js";
import { PARTNER_WRITE_ORIGINS as MEND_CALLERS } from "../mendwell/public/bridge/callers.js";
import { ReservePart } from "../voltparts/public/bridge/reserve-part-window.js";
import { BookAppointment } from "../mendwell/public/bridge/book-appointment-window.js";
import { requestedFrom } from "../shared/public/bridge/write-flow.js";

const W3GENT = "https://w3gent.vercel.app";
const read = (p) => JSON.parse(readFileSync(fileURLToPath(new URL("../" + p, import.meta.url)), "utf8"));
const SITES = {
  voltparts: { origin: "https://voltparts-agentic.vercel.app", network: "parts_supply", example: "voltparts.w3gent.json" },
  mendwell: { origin: "https://mendwell-agentic.vercel.app", network: "repair_service", example: "mendwell.w3gent.json" },
};

test("callers and allowed_peers include W3GENT on both sites", () => {
  assert.ok(VOLT_CALLERS.includes(W3GENT));
  assert.ok(MEND_CALLERS.includes(W3GENT));
  assert.ok(!VOLT_CALLERS.includes("*") && !MEND_CALLERS.includes("*"));
  for (const site of Object.keys(SITES)) assert.ok(read(`${site}/public/agent-manifest.json`).allowed_peers.includes(W3GENT), site);
});

test("each site's declaration file equals its manifest block and the community example, and names its own origin and network", () => {
  for (const [site, s] of Object.entries(SITES)) {
    const file = read(`${site}/public/.well-known/w3gent.json`);
    assert.deepEqual(read(`${site}/public/agent-manifest.json`).w3gent, file, site + ": manifest block");
    assert.deepEqual(read(`../community/examples/${s.example}`), file, site + ": community example");
    assert.equal(file.version, "w3gent.capabilities/v1");
    assert.equal(file.provider.origin, s.origin);
    assert.equal(file.provider.network_url, `${s.origin}/${s.network}`);
    for (const c of file.capabilities) {
      if (c.reuse === "write") assert.ok(Array.isArray(c.embed_origins) && c.embed_origins.length && !c.embed_origins.includes("*"), c.action_name);
    }
  }
});

test("requested_from names the host only when it is a valid origin other than the caller's", () => {
  assert.equal(requestedFrom(W3GENT, "https://shop.example"), "shop.example");
  assert.equal(requestedFrom(W3GENT, "http://127.0.0.1:8803"), "127.0.0.1:8803");
  assert.equal(requestedFrom(W3GENT, W3GENT), null);
  assert.equal(requestedFrom(W3GENT, "http://plain.example"), null);
  assert.equal(requestedFrom(W3GENT, "https://shop.example/path"), null);
  assert.equal(requestedFrom(W3GENT, "javascript:alert(1)"), null);
  assert.equal(requestedFrom(W3GENT, undefined), null);
  assert.equal(requestedFrom(W3GENT, "x".repeat(300)), null);
});

const memStorage = () => ({ setItem() {}, getItem: () => null });
const fetchFrom = (map) => async (url) => new Response(JSON.stringify(Object.entries(map).find(([k]) => String(url).startsWith(k))?.[1] ?? { ok: false }), { headers: { "content-type": "application/json" } });
const quoteOk = { ok: true, sku: "BAT-PXL7A-01", name: "Pixel 7a replacement battery", quantity: 1, unitPrice: 1250, total: 1250, currency: "INR", expectedRevision: 3, available: 6 };

async function introOf(start, args, callerOrigin, fetchMap) {
  let spec;
  start(args, { callerOrigin }, { fetchImpl: fetchFrom(fetchMap), render: (s) => (spec = s), holdMs: 0, storage: memStorage() });
  for (let i = 0; i < 20 && !spec; i++) await new Promise((r) => setTimeout(r, 0));
  return spec.intro;
}

test("the window intro names the page when given", async () => {
  const volt = await introOf((a, c, o) => ReservePart.start(a, c, o), { sku: "BAT-PXL7A-01", quantity: 1, requested_from: "https://w3gent-embed-test.vercel.app" }, W3GENT, { "/api/quote": quoteOk });
  assert.equal(volt, "The assistant on w3gent.vercel.app asked VoltParts, for a page on w3gent-embed-test.vercel.app, to reserve this part for you. Check it, then add your details here. The chat only receives the reservation reference.");
  const plain = await introOf((a, c, o) => ReservePart.start(a, c, o), { sku: "BAT-PXL7A-01", quantity: 1 }, "https://mendwell-agentic.vercel.app", { "/api/quote": quoteOk });
  assert.equal(plain, "The assistant on mendwell-agentic.vercel.app asked VoltParts to reserve this part for you. Check it, then add your details here. The chat only receives the reservation reference.");
  const mend = await introOf(
    (a, c, o) => BookAppointment.start(a, c, o),
    { serviceId: "battery", device: "Google Pixel 7a", date: "2026-12-01", time: "11:00", requested_from: "https://w3gent-embed-test.vercel.app" },
    W3GENT,
    {
      "/api/slots": { ok: true, slots: [{ time: "11:00", available: true }] },
      "/api/estimate": { ok: true, service: { name: "Battery replacement" }, device: { name: "Google Pixel 7a" }, estimatedLabor: 549 },
    },
  );
  assert.match(mend, /^The assistant on w3gent\.vercel\.app asked Mendwell, for a page on w3gent-embed-test\.vercel\.app, to book this repair for you\./);
});

test("the reserve_part and book_appointment schemas accept requested_from and still refuse unknown fields", () => {
  for (const def of [ReservePart.definition(), BookAppointment.definition()]) {
    assert.deepEqual(def.inputSchema.properties.requested_from, { type: "string", maxLength: 200, description: "Only for embeds: the page that asked, as reported by the calling site." }, def.name);
    assert.equal(def.inputSchema.additionalProperties, false, def.name);
    assert.ok(!def.inputSchema.required.includes("requested_from"), def.name);
  }
});
