import { test } from "node:test";
import assert from "node:assert/strict";
import { RELATIVE_DAYS, isDateField, resolveDays, bookArgs, togetherLine } from "../src/lib/agentic/widget-args.js";

const DATED = { properties: { serviceId: { type: "string", enum: ["battery"] }, date: { type: "string", description: "YYYY-MM-DD" } } };

test("the relative days a maker can pick", () => {
  assert.deepEqual(RELATIVE_DAYS, ["today", "tomorrow", "in 2 days"]);
});

test("date fields are found by format, name or description", () => {
  assert.equal(isDateField("date", {}), true);
  assert.equal(isDateField("when", { format: "date" }), true);
  assert.equal(isDateField("start", { description: "Day, YYYY-MM-DD" }), true);
  assert.equal(isDateField("serviceId", { type: "string" }), false);
});

test("tomorrow is the viewer's own tomorrow, late at night too", () => {
  assert.deepEqual(resolveDays({ serviceId: "battery", date: "tomorrow" }, DATED, new Date(2026, 11, 22, 23, 30)), { serviceId: "battery", date: "2026-12-23" });
  assert.equal(resolveDays({ date: "in 2 days" }, DATED, new Date(2026, 11, 30, 10)).date, "2027-01-01");
  assert.equal(resolveDays({ date: "today" }, DATED, new Date(2026, 11, 22, 1)).date, "2026-12-22");
});

test("a fixed date and a non-date field stay as they are", () => {
  assert.equal(resolveDays({ date: "2026-12-25" }, DATED, new Date(2026, 11, 22)).date, "2026-12-25");
  assert.equal(resolveDays({ note: "tomorrow" }, { properties: { note: { type: "string" } } }, new Date(2026, 11, 22)).note, "tomorrow");
});

test("booking takes the read's inputs and the picked row, and says what's missing", () => {
  const write = { properties: { serviceId: {}, device: {}, date: {}, time: {} }, required: ["serviceId", "device", "date", "time"] };
  assert.deepEqual(bookArgs({ serviceId: "battery", date: "2026-12-23" }, { time: "09:30", at: "x", available: true }, write), { args: { serviceId: "battery", date: "2026-12-23", time: "09:30" }, missing: ["device"] });
  assert.deepEqual(bookArgs({ sku: "BAT-1", quantity: 1 }, null, { properties: { sku: {}, quantity: {} }, required: ["sku", "quantity"] }), { args: { sku: "BAT-1", quantity: 1 }, missing: [] });
});

test("booking never passes requested_from from the read", () => {
  assert.deepEqual(bookArgs({ requested_from: "evil", sku: "A" }, null, { properties: { sku: {}, requested_from: {} }, required: [] }).args, { sku: "A" });
});

test("the together line adds prices and gives the earliest time", () => {
  assert.equal(togetherLine([{ name: "VoltParts", price: 1250, when: null }, { name: "Mendwell", price: 549, when: "2026-12-23 09:30" }]), "Together: ₹1,799 · earliest 2026-12-23 09:30");
  assert.equal(togetherLine([{ name: "A", price: null, when: "2026-12-23 09:30" }, { name: "B", price: 10, when: null }]), "Together: earliest 2026-12-23 09:30");
  assert.equal(togetherLine([{ name: "A", price: null, when: null }, { name: "B", price: 10, when: null }]), null);
  assert.equal(togetherLine([{ name: "A", price: 1, when: null }]), null);
});
