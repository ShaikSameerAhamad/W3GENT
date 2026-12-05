// The one trip across two shops: its question, and what it reads from the shops' public data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { visitDate, bothShopsQuestion, bookingRequest, partFacts, slotFacts } from "../src/lib/app/trip.js";
import { waitExamples } from "../src/lib/app/wait.js";

test("the visit date is three days ahead in India", () => {
  assert.equal(visitDate(Date.parse("2026-12-05T10:00:00Z")), "2026-12-08");
  assert.equal(visitDate(Date.parse("2026-12-05T20:00:00Z")), "2026-12-09");
});

test("the fixed question names the service, device and date, and forbids booking", () => {
  const q = bothShopsQuestion("2026-12-08");
  for (const part of ["VoltParts", "Mendwell", '"screen"', "PXL7A", "2026-12-08", "Do not book or reserve anything."]) assert.ok(q.includes(part), part);
  assert.match(bookingRequest("2026-12-08"), /Book .*2026-12-08/);
});

test("only the Pixel screen counts as the part", () => {
  const items = [{ key: "DEMO-PXL7A-01", values: { stock: 0 } }, { key: "BAT-1", values: { stock: 6 } }, { key: "SCR-PXL7A-01", values: { stock: 0, price: 2490 } }];
  assert.deepEqual(partFacts(items), { sku: "SCR-PXL7A-01", stock: 0, price: 2490 });
  assert.equal(partFacts(items.slice(0, 2)), null);
  assert.equal(partFacts([{ key: "SCR-PXL7A-01", values: {} }]), null);
});

test("the next free screen slot comes from the repair shop's feed", () => {
  assert.equal(slotFacts([{ key: "screen", values: { days_to_next_slot: 1 } }]), 1);
  assert.equal(slotFacts([]), null);
});

test("the sold-out screen is a wait of its own, on a real item", () => {
  const screen = waitExamples().find((x) => x.id === "screen");
  assert.deepEqual([screen.item, screen.field, screen.op, screen.value, Boolean(screen.demoItem), screen.hidden], ["SCR-PXL7A-01", "stock", "gt", 0, false, true]);
});
