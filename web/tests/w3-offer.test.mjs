// Pickers built from what a site really returned, and only when the person is trying to choose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offer } from "../agent/w3-offer.js";
import { present } from "../agent/w3-present.js";

const slots = { action: "get_open_slots", result: { ok: true, date: "2026-12-09", slots: [{ time: "09:30", available: true }, { time: "11:00", available: false }, { time: "16:30", available: true }] } };
const services = { action: "list_repair_services", result: { ok: true, services: [{ id: "screen", name: "Display replacement", labor: 899, duration: 60 }, { id: "battery", name: "Battery replacement", labor: 549, duration: 45 }] } };
const parts = (stock) => ({ action: "find_compatible_parts", result: { ok: true, parts: [{ sku: "BAT-PXL7A-01", name: "Zorvane 7A replacement battery", price: 1250, stock }, { sku: "SCR-PXL7A-01", name: "Zorvane 7A OLED screen", price: 2490, stock: 0 }] } });
const titles = (c) => c?.options.map((o) => o.title) ?? null;

test("asking for times offers only the free ones, with their date", () => {
  assert.deepEqual(titles(offer("What times are free tomorrow for a battery replacement?", [services, slots])), ["09:30", "16:30"]);
  const card = offer("any free slots?", [slots]);
  // The date travels in the title and in what a tap sends.
  assert.match(card.title, /9 Dec/);
  assert.equal(card.choosePrefix, "On 2026-12-09 I'll take");
});

test("wanting a repair with no date yet offers the services", () => {
  assert.deepEqual(titles(offer("I want to book a repair at Mendwell.", [services])), ["Display replacement", "Battery replacement"]);
});

test("wanting to buy offers quantities within stock, or a restock watch when sold out", () => {
  assert.deepEqual(titles(offer("I want 2 Zorvane 7A batteries from VoltParts.", [parts(2)])), ["Reserve 1", "Reserve 2"]);
  assert.equal(offer("I want 2 Zorvane 7A batteries from VoltParts.", [parts(2)]).choosePrefix, "Zorvane 7A replacement battery");
  assert.deepEqual(titles(offer("I want 2 Zorvane 7A batteries from VoltParts.", [parts(0)])), ["Tell me when 2 or more are back: Zorvane 7A replacement battery (BAT-PXL7A-01)"]);
});

test("questions, thanks, comparisons and refusals to book get nothing", () => {
  for (const request of ["How many Zorvane 7A batteries does VoltParts have?", "Does Mendwell do Zorvane 7A battery replacements?", "Thanks!", "Compare the battery price with the repair cost.", "What is the labor cost? Do not book anything.", "How much is a screen repair?"])
    assert.equal(offer(request, [services, parts(4)]), null, request);
});

test("nothing is offered without data, or once a reference exists", () => {
  assert.equal(offer("Book 16:30", []), null);
  assert.equal(present(null, "Done! Reference MW-7416FC36.", { request: "Book a repair tomorrow", reads: [slots] }), null);
});

test("the agent's own card wins; otherwise the shop's data is offered", () => {
  const form = { version: 1, components: [{ kind: "form", id: "f", schema: { type: "object", properties: { date: { type: "string" } } } }] };
  assert.deepEqual(present(form, "Which date?", { request: "Book a repair", reads: [services] }), form);
  assert.equal(present(null, "Here are the times.", { request: "what times are free?", reads: [slots] }).components[0].title, "Free times · Wed, 9 Dec");
});

test("a Hinglish question about a slot gets the free times too", () => {
  assert.deepEqual(titles(offer("Mendwell me kal battery change ka slot hai kya?", [slots])), ["09:30", "16:30"]);
});
