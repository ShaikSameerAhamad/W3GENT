import { test } from "node:test";
import assert from "node:assert/strict";
import { presentResult } from "../src/lib/agentic/present-result.js";

const SLOTS = { ok: true, date: "2026-12-23", demo: true, timezone: "Asia/Kolkata", slots: [{ time: "09:30", at: "2026-12-23T09:30:00", available: true }, { time: "11:00", at: "2026-12-23T11:00:00", available: false }] };
const QUOTE = { ok: true, sku: "BAT-PXL7A-01", name: "Zorvane 7A replacement battery", quantity: 1, unitPrice: 1250, total: 1250, currency: "INR", expectedRevision: 15, available: 4 };
const strings = (p) => [...p.facts.flat(), ...(p.table ? [...p.table.columns, ...p.table.rows.flatMap((r) => r.cells)] : []), p.note ?? ""];

test("a list of slots becomes a table of times with ✓, without ok, demo or the ISO time", () => {
  const p = presentResult(SLOTS);
  assert.deepEqual(p.facts, [["Date", "2026-12-23"]]);
  assert.deepEqual(p.table.columns, ["Time", "Available"]);
  assert.deepEqual(p.table.rows[0].cells, ["09:30", "✓"]);
  assert.deepEqual(p.table.rows[1].cells, ["11:00", "—"]);
  assert.equal(p.table.rows[0].enabled, true);
  assert.equal(p.table.rows[1].enabled, false);
  assert.equal(p.table.rows[0].raw.time, "09:30");
  assert.equal(p.note, "Times in Asia/Kolkata");
  assert.equal(p.empty, false);
});

test("money shows in the result's currency and bookkeeping fields are hidden", () => {
  const p = presentResult(QUOTE);
  assert.deepEqual(p.facts, [["Sku", "BAT-PXL7A-01"], ["Name", "Zorvane 7A replacement battery"], ["Quantity", "1"], ["Unit price", "₹1,250"], ["Total", "₹1,250"], ["Available", "4"]]);
  assert.equal(p.table, null);
});

test("a ...Display field is shown under the plain name", () => {
  const p = presentResult({ ok: true, price: 1250, priceDisplay: "₹1,250.00", priceUnits: "whole rupees" });
  assert.deepEqual(p.facts, [["Price", "₹1,250.00"]]);
});

test("nothing to show is empty, never blank", () => {
  assert.equal(presentResult({ ok: true, slots: [] }).empty, true);
  assert.equal(presentResult(null).empty, true);
  assert.equal(presentResult({ ok: true, demo: true }).empty, true);
});

test("labels are words", () => {
  const p = presentResult({ days_to_next_slot: 1, nextSlotAt: "x" });
  assert.deepEqual(p.facts.map((f) => f[0]), ["Days to next slot", "Next slot at"]);
});

test("no raw keys reach the visitor", () => {
  for (const v of [SLOTS, QUOTE, { ok: true, a: { b: { c: 1 } }, list: [1, 2] }]) {
    for (const s of strings(presentResult(v))) {
      assert.ok(!/\w\.\d|\bok\b|\bdemo\b/i.test(s), s);
    }
  }
});

test("a list of plain values reads as one fact", () => {
  assert.deepEqual(presentResult({ validDates: ["2026-12-23", "2026-12-24"] }).facts, [["Valid dates", "2026-12-23, 2026-12-24"]]);
});

test("a refusal shows its reason", () => {
  const p = presentResult({ ok: false, reason: "Select a date between tomorrow and ten days ahead." });
  assert.deepEqual(p.facts, [["Reason", "Select a date between tomorrow and ten days ahead."]]);
  assert.equal(p.refused, true);
});
