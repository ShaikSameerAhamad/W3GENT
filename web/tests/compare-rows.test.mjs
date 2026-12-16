import { test } from "node:test";
import assert from "node:assert/strict";
import { compareRows, pickFields } from "../src/lib/app/compare-rows.js";

const volt = { siteName: "VoltParts", item: "BAT-PXL7A-01", fields: { price: { amount: 1250, currency: "INR" } }, sourceTime: "2026-12-15T11:20:55Z" };
const mend = { siteName: "Mendwell Repair", item: "battery", fields: { when: { days: 1 } }, sourceTime: "2026-12-15T11:20:57Z" };

test("rows show only what each pick's feed declares", () => {
  const r = compareRows([volt, mend]);
  assert.deepEqual(r.price, ["₹1,250", null]);
  assert.deepEqual(r.when, [null, "Next slot in 1 day"]);
  assert.equal(r.together, null, "Mendwell's feed has no price, so no total");
});

test("together needs two prices in one currency and a time", () => {
  const a = { siteName: "A", item: "x", fields: { price: { amount: 1250, currency: "INR" } }, sourceTime: null };
  const b = { siteName: "B", item: "y", fields: { price: { amount: 4550, currency: "INR" }, when: { days: 2 } }, sourceTime: null };
  assert.deepEqual(compareRows([a, b]).together, { total: "₹5,800", doneBy: "Next slot in 2 days" });
  assert.equal(compareRows([a, { ...b, fields: { ...b.fields, price: { amount: 10, currency: "USD" } } }]).together, null);
  assert.equal(compareRows([a, { ...b, fields: { price: b.fields.price } }]).together, null, "no time");
  assert.equal(compareRows([a, b, a]).together, null, "only for exactly two");
  assert.deepEqual(compareRows([]), { price: [], when: [], together: null });
});

test("pickFields reads only declared safe fields from a feed item", () => {
  const voltDecl = { safe_fields: [{ name: "stock", type: "integer" }, { name: "price", type: "number" }] };
  assert.deepEqual(pickFields({ sku: "B", stock: 2, price: 1250 }, voltDecl, { currency: "INR" }), { price: { amount: 1250, currency: "INR" } });
  assert.deepEqual(pickFields({ sku: "B", price: 1250 }, voltDecl, {}), {}, "a price without a declared currency is not shown");
  const mendDecl = { safe_fields: [{ name: "days_to_next_slot", type: "integer" }] };
  assert.deepEqual(pickFields({ serviceId: "battery", days_to_next_slot: 1 }, mendDecl, {}), { when: { days: 1 } });
  assert.deepEqual(pickFields({ price: 9 }, { safe_fields: [] }, { currency: "INR" }), {}, "undeclared fields are ignored");
});

// Final review: prices are shown as the feed gives them, never rounded.
test("prices keep their decimals, and the Together total adds the real amounts", () => {
  const a = { siteName: "A", item: "x", fields: { price: { amount: 1299.5, currency: "INR" }, when: { days: 3 } } };
  const b = { siteName: "B", item: "y", fields: { price: { amount: 0.25, currency: "INR" } } };
  const r = compareRows([a, b]);
  assert.equal(r.price[0], "₹1,299.50");
  assert.equal(r.together.total, "₹1,299.75");
  assert.equal(compareRows([{ siteName: "U", item: "z", fields: { price: { amount: 9.99, currency: "USD" } } }]).price[0], "$9.99");
});
