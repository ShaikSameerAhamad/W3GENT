import { test } from "node:test";
import assert from "node:assert/strict";
import { makerFields, readSchemaOf, defaultValues, defaultAlert, previewPart, partBody } from "../src/lib/app/widget-maker.js";

const SLOTS = {
  capabilityId: "cap_000000000001", actionName: "get_open_slots", name: "Open repair slots", description: "Free slots.", bridgeUrl: "https://m.example/bridge/action-bridge.html",
  provider: { name: "Mendwell", origin: "https://m.example" },
  inputSchema: { type: "object", properties: { serviceId: { type: "string", enum: ["screen", "battery"] }, date: { type: "string", description: "YYYY-MM-DD" }, requested_from: { type: "string" } }, required: ["serviceId", "date"] },
  book: { capabilityId: "cap_000000000002", actionName: "book_appointment", name: "Book a repair", inputSchema: { properties: {} }, bridgeUrl: "https://m.example/bridge/action-bridge.html", origins: ["https://w3gent.vercel.app"] },
  alert: { itemKey: "serviceId", fields: [{ name: "days_to_next_slot", type: "integer" }], followup: "book_appointment" },
};
const PART = { ...SLOTS, capabilityId: "cap_000000000003", name: "Live part availability", inputSchema: { properties: { sku: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 3 } }, required: ["sku", "quantity"] }, book: null, alert: { itemKey: "sku", fields: [{ name: "stock", type: "integer" }, { name: "price", type: "number" }, { name: "revision", type: "integer" }], followup: null } };

test("the maker's fields: dates offer days, enums are lists, requested_from never shows", () => {
  const f = makerFields(SLOTS.inputSchema);
  assert.deepEqual(f.map((x) => [x.name, x.kind]), [["serviceId", "enum"], ["date", "day"]]);
  assert.equal(f[0].label, "Service id");
});

test("sensible starting values", () => {
  assert.deepEqual(defaultValues(makerFields(SLOTS.inputSchema)), { serviceId: "screen", date: "tomorrow" });
  assert.deepEqual(defaultValues(makerFields(PART.inputSchema)), { sku: "", quantity: "1" });
});

test("the alert a site's feed suggests", () => {
  assert.deepEqual(defaultAlert(PART.alert), { field: "stock", op: "gt", value: 0 });
  assert.deepEqual(defaultAlert(SLOTS.alert), { field: "days_to_next_slot", op: "lte", value: 1 });
  assert.deepEqual(defaultAlert({ itemKey: "id", fields: [{ name: "temperature", type: "number" }] }), { field: "temperature", op: "gt", value: 0 });
  assert.equal(defaultAlert(null), null);
});

test("what the server is sent for a part", () => {
  const body = partBody(SLOTS, { values: { serviceId: "battery", date: "tomorrow" }, book: true, alertOn: true, alert: { field: "days_to_next_slot", op: "lte", value: 1 } });
  assert.deepEqual(body, { capabilityId: SLOTS.capabilityId, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: { field: "days_to_next_slot", op: "lte", value: 1 } });
  const q = partBody(PART, { values: { sku: "BAT-1", quantity: "2" }, book: true, alertOn: false, alert: null });
  assert.deepEqual(q, { capabilityId: PART.capabilityId, args: { sku: "BAT-1", quantity: 2 }, book: false, alert: null }, "no booking offered means none is asked for");
});

test("an alert needs the item filled in", () => {
  assert.equal(partBody(PART, { values: { sku: "", quantity: "1" }, book: false, alertOn: true, alert: { field: "stock", op: "gt", value: 0 } }).alert, null);
});

test("the preview part looks like the server's view", () => {
  const p = previewPart(SLOTS, { values: { serviceId: "battery", date: "tomorrow" }, book: true, alertOn: true, alert: { field: "days_to_next_slot", op: "lte", value: 1 } });
  assert.equal(p.status, "active");
  assert.equal(p.read.capability.actionName, "get_open_slots");
  assert.equal(p.read.name, "Open repair slots");
  assert.deepEqual(p.read.args, { serviceId: "battery", date: "tomorrow" });
  assert.equal(p.book.capability.actionName, "book_appointment");
  assert.deepEqual(p.alert, { provider: "https://m.example", actionName: "get_open_slots", itemKey: "serviceId", item: "battery", field: "days_to_next_slot", op: "lte", value: 1, followup: "book_appointment" });
});

// Live check, 22 Dec: Mendwell's slots read takes a bare string serviceId; only its booking lists the ids.
test("a read field with no list borrows the follow-up write's list for the same name", () => {
  const live = { ...SLOTS, inputSchema: { type: "object", properties: { serviceId: { type: "string", description: "Service" }, date: { type: "string", description: "YYYY-MM-DD" } }, required: ["serviceId", "date"] },
    book: { ...SLOTS.book, inputSchema: { properties: { serviceId: { type: "string", enum: ["screen", "battery"] }, date: { type: "string", maxLength: 10 }, time: { type: "string", enum: ["09:30"] } } } } };
  const f = makerFields(readSchemaOf(live));
  assert.deepEqual(f.map((x) => [x.name, x.kind]), [["serviceId", "enum"], ["date", "day"]]);
  assert.deepEqual(f[0].options, ["screen", "battery"]);
  // Only same-named fields are borrowed; the write's own extra fields never join the read.
  assert.equal(f.some((x) => x.name === "time"), false);
  assert.deepEqual(partBody(live, { values: { serviceId: "battery", date: "tomorrow" }, book: true, alertOn: false, alert: null }).args, { serviceId: "battery", date: "tomorrow" });
  // A read with its own list keeps it.
  assert.deepEqual(makerFields(readSchemaOf(SLOTS))[0].options, ["screen", "battery"]);
});
