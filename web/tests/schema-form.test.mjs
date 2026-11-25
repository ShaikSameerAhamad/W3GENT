import { test } from "node:test";
import assert from "node:assert/strict";
import { formFields, collectArgs } from "../src/lib/agentic/schema-form.js";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["sku", "quantity"],
  properties: {
    sku: { type: "string", maxLength: 20, description: "SKU" },
    quantity: { type: "integer", minimum: 1, maximum: 3 },
    time: { type: "string", enum: ["10:00", "14:00"] },
    express: { type: "boolean" },
    weight: { type: "number", minimum: 0 },
  },
};

test("flat schemas become fields", () => {
  const r = formFields(schema);
  assert.equal(r.ok, true);
  assert.deepEqual(r.fields.map((f) => [f.name, f.kind, f.required]), [["sku", "text", true], ["quantity", "integer", true], ["time", "enum", false], ["express", "boolean", false], ["weight", "number", false]]);
  const q = r.fields.find((f) => f.name === "quantity");
  assert.equal(q.min, 1);
  assert.equal(q.max, 3);
  assert.equal(r.fields[0].maxLength, 20);
  assert.equal(r.fields[0].description, "SKU");
  assert.deepEqual(r.fields[2].options, ["10:00", "14:00"]);
  assert.deepEqual(formFields({ type: "object" }), { ok: true, fields: [] });
});

test("nested schemas are unsupported", () => {
  for (const s of [
    { type: "object", properties: { a: { type: "object", properties: {} } } },
    { type: "object", properties: { a: { type: "array", items: { type: "string" } } } },
    { type: "array" },
    null,
    { type: "object", properties: { a: { oneOf: [{ type: "string" }] } } },
  ]) assert.deepEqual(formFields(s), { ok: false, reason: "unsupported_schema" }, JSON.stringify(s));
});

test("collectArgs enforces required, integer bounds, enum and maxLength", () => {
  const { fields } = formFields(schema);
  assert.deepEqual(collectArgs(fields, { sku: "BAT-1", quantity: "2", time: "", express: "true", weight: "1.5" }), { ok: true, args: { sku: "BAT-1", quantity: 2, express: true, weight: 1.5 } });
  const bad = collectArgs(fields, { sku: "", quantity: "9", time: "11:00", weight: "-1" });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ["quantity", "sku", "time", "weight"]);
  assert.equal(collectArgs(fields, { sku: "x".repeat(21), quantity: "1" }).errors.sku !== undefined, true);
  assert.equal(collectArgs(fields, { sku: "a", quantity: "1.5" }).errors.quantity !== undefined, true);
  assert.equal(collectArgs(fields, { sku: "a", quantity: "abc" }).errors.quantity !== undefined, true);
  assert.deepEqual(collectArgs(fields, { sku: "a", quantity: "1", express: "false" }).args, { sku: "a", quantity: 1, express: false });
});
