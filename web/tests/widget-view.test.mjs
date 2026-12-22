import { test } from "node:test";
import assert from "node:assert/strict";
import { bookMode, partState, alertWords, readArgsFor, missingInputs } from "../src/lib/agentic/widget-view.js";

const SELF = "https://w3gent.vercel.app";
const part = (over = {}) => ({ status: "active", provider: { name: "Mendwell", origin: "https://mendwell-agentic.vercel.app" }, read: { capability: { inputSchema: {} }, args: {} }, book: { capability: {}, origins: ["https://w3gent-embed-test.vercel.app", SELF] }, alert: null, ...over });

test("Book works on the link, and on a host the site allows", () => {
  assert.equal(bookMode(part(), { framed: false, host: null, selfOrigin: SELF }), "here");
  assert.equal(bookMode(part(), { framed: true, host: "https://w3gent-embed-test.vercel.app", selfOrigin: SELF }), "here");
});

test("on a host the site doesn't allow, Book points to the site instead", () => {
  assert.equal(bookMode(part(), { framed: true, host: "https://blog.example", selfOrigin: SELF }), "elsewhere");
  assert.equal(bookMode(part(), { framed: true, host: null, selfOrigin: SELF }), "elsewhere");
  assert.equal(bookMode(part({ book: { capability: {}, origins: ["https://blog.example"] } }), { framed: false, host: null, selfOrigin: SELF }), "elsewhere");
});

test("no booking, or a part that's off, has no Book", () => {
  assert.equal(bookMode(part({ book: null }), { framed: false, host: null, selfOrigin: SELF }), "none");
  assert.equal(bookMode(part({ status: "withdrawn" }), { framed: false, host: null, selfOrigin: SELF }), "none");
});

test("a part's state from its read", () => {
  assert.equal(partState(undefined), "loading");
  assert.equal(partState({ ok: false, reason: "bridge_unavailable" }), "unreachable");
  assert.equal(partState({ ok: false, reason: "not_shared" }), "off");
  assert.equal(partState({ ok: true, value: { ok: true, slots: [] } }), "empty");
  assert.equal(partState({ ok: true, value: { ok: true, stock: 4 } }), "ok");
});

test("an alert is said in plain words", () => {
  assert.equal(alertWords({ field: "stock", op: "gt", value: 0 }), "Alert me when it's back in stock");
  assert.equal(alertWords({ field: "days_to_next_slot", op: "lte", value: 1 }), "Alert me when there's a slot within 1 day");
  assert.equal(alertWords({ field: "days_to_next_slot", op: "lte", value: 3 }), "Alert me when there's a slot within 3 days");
  assert.equal(alertWords({ field: "price", op: "lt", value: 1000 }), "Alert me when price is below 1000");
});

test("a read's saved day is the viewer's own", () => {
  const p = part({ read: { capability: { inputSchema: { properties: { date: { type: "string", description: "YYYY-MM-DD" } } } }, args: { serviceId: "battery", date: "tomorrow" } } });
  assert.deepEqual(readArgsFor(p, new Date(2026, 11, 22, 12)), { serviceId: "battery", date: "2026-12-23" });
});

test("the price and earliest time a card adds to the together line", async () => {
  const { priceOf, whenOf } = await import("../src/lib/agentic/widget-view.js");
  assert.equal(priceOf({ ok: true, unitPrice: 1250, total: 1250, quantity: 1 }), 1250);
  assert.equal(priceOf({ ok: true, price: 549 }), 549);
  assert.equal(priceOf({ ok: true, slots: [] }), null);
  const slots = { ok: true, date: "2026-12-23", slots: [{ time: "09:30", available: false }, { time: "11:00", available: true }] };
  assert.equal(whenOf(slots), "2026-12-23 11:00");
  assert.equal(whenOf({ ok: true, date: "2026-12-23", slots: [{ time: "09:30", available: false }] }), null);
  assert.equal(whenOf({ ok: true, stock: 4 }), null);
});

// Owner's test 9: with the SKU box empty the preview asked the shop anyway and showed an error.
test("a read with an empty required input names what to fill in, and isn't run", () => {
  const schema = { properties: { sku: { type: "string" }, quantity: { type: "integer" }, note: { type: "string" } }, required: ["sku", "quantity"] };
  assert.deepEqual(missingInputs(schema, { quantity: 1 }), ["Sku"]);
  assert.deepEqual(missingInputs(schema, { sku: "  ", quantity: 1 }), ["Sku"]);
  assert.deepEqual(missingInputs(schema, { sku: "BAT-1", quantity: 1 }), []);
  assert.deepEqual(missingInputs(schema, {}), ["Sku", "Quantity"]);
  assert.deepEqual(missingInputs(undefined, {}), []);
});
