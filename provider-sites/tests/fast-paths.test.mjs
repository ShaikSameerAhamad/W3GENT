// Fewer AI calls per question without losing a check (21 Dec 2026): each rule removes a repeat call.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const agent = (site, file) => JSON.parse(fs.readFileSync(new URL(`../${site}/public/${file}`, import.meta.url), "utf8")).tools[0].instructions;
const mendwell = agent("mendwell", "repair_service.hocon");
const voltparts = agent("voltparts", "parts_supply.hocon");

test("Mendwell asks VoltParts once for SKU, stock and price, and names the SKU", () => {
  assert.match(mendwell, /use parts_supply: ask it for the SKU, stock and price in one request, and give the SKU in your answer\./);
});

test("Mendwell watches with the SKU it already has instead of asking VoltParts again", () => {
  assert.match(mendwell, /Use the SKU already in this chat; don't ask VoltParts again just to get it\./);
});

test("VoltParts answers stock from the compatible-parts lookup and checks again only before a reservation", () => {
  assert.match(voltparts, /use website_find_compatible_parts, which returns live stock and prices \(website_get_parts_catalog when the device is unknown\)\. Call website_get_part_availability right before a reservation or when you have only a SKU\./);
  assert.match(voltparts, /Use website_reserve_part only on an explicit request and after checking current stock\./);
  assert.doesNotMatch(voltparts, /then website_get_part_availability to verify stock/);
});

// 21 Dec 2026: a bare watch address ran off the chat bubble and wasn't clickable.
const LINK_RULE = /Write a web address as a short link with words, such as \[Manage this watch on W3GENT\]\(address\), never as a bare address\./;
test("both shops' agents write web addresses as short clickable links", () => {
  assert.match(mendwell, LINK_RULE);
  assert.match(voltparts, LINK_RULE);
});

test("long text wraps inside the shops' chat bubbles", () => {
  const css = fs.readFileSync(new URL("../shared/public/agent.css", import.meta.url), "utf8");
  assert.match(css, /\.ns-msg\{overflow-wrap:anywhere\}/);
});

// Owner's test 7 (21 Dec 2026): the AI booked "pixel-battery-replace", the visitor approved it,
// Mendwell refused it, and the visitor had to approve a second card. With the real service ids
// listed, a made-up one is refused before any card is shown.
test("Mendwell's service actions accept only its real service ids", async () => {
  globalThis.document = { body: { dataset: { type: "repair" } } };
  const { registerActions } = await import(new URL("../shared/public/site-actions.js", import.meta.url));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  delete globalThis.document;
  const { SERVICES } = await import(new URL("../backend-worker/src/catalog.js", import.meta.url));
  const ids = SERVICES.map((x) => x.id);
  assert.deepEqual(ids, ["screen", "battery", "charging", "diagnostic"]);
  for (const name of ["book_appointment", "get_open_slots", "get_labor_quote"]) {
    assert.deepEqual(actions.get(name)?.inputSchema.properties.serviceId.enum, ids, name);
  }
});

// Owner's test 7 again: the card showed 2026-07-23 for "tomorrow". Only Mendwell's own booking
// dates and times pass, so a wrong one is refused before any card is shown.
test("Mendwell's booking accepts only its allowed dates and times", async () => {
  globalThis.document = { body: { dataset: { type: "repair" } } };
  const { registerActions } = await import(new URL("../shared/public/site-actions.js", import.meta.url));
  const actions = new Map();
  registerActions({ register: (a) => actions.set(a.name, a) });
  delete globalThis.document;
  const { allowedTimes } = await import(new URL("../backend-worker/src/catalog.js", import.meta.url));
  const p = actions.get("book_appointment").inputSchema.properties;
  assert.deepEqual(p.time.enum, allowedTimes);
  const dates = actions.get("get_booking_dates").execute().validDates;
  assert.deepEqual(p.date.enum, dates);
});

test("a visitor who asked to book gets the approval card right after picking a time, not a 'say yes' in chat", () => {
  assert.match(mendwell, /When the visitor has asked to book and then picks a time, call website_book_appointment right away: its approval card is their consent, so never ask "shall I book it\?" in chat\./);
});
