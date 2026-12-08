// The shapes the free model really sends must draw, using the built runtime's own validator.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildTemp, haveOffline, skipReason } from "./build-helper.mjs";

const skip = skipReason(haveOffline);
const runtime = skip ? null : join(await buildTemp(), "public", "runtime");
const normalize = async (v) => (await import(pathToFileURL(join(runtime, "cruse.js")).href)).normalizePresentation(v);

test("a form written with type and a list of fields (seen live) is accepted", { skip }, async () => {
  const sent = { version: 1, components: [{ type: "form", name: "booking", title: "Book a repair", fields: [{ name: "service", label: "Repair service", type: "select", required: true, options: [{ label: "Battery replacement — ₹549", value: "battery_replacement" }, { label: "Display replacement — ₹899", value: "display_replacement" }] }, { name: "date", label: "Date", type: "date" }] }] };
  const { presentation, issues } = await normalize(sent);
  assert.deepEqual(issues, []);
  const form = presentation.components[0];
  assert.equal(form.kind, "form");
  assert.deepEqual(form.schema.properties.service.enum, ["Battery replacement — ₹549", "Display replacement — ₹899"]);
  assert.equal(form.schema.properties.date.format, "date");
  assert.deepEqual(form.schema.required, ["service"]);
});

test("choices and tables in the same loose style are accepted; a right one is unchanged", { skip }, async () => {
  const choice = await normalize({ type: "choices", options: ["09:30", { label: "16:30" }] });
  assert.deepEqual(choice.presentation.components[0].options.map((o) => o.title), ["09:30", "16:30"]);
  const table = await normalize({ type: "table", columns: [{ label: "Shop" }, { label: "Price" }], rows: [{ Shop: "VoltParts", Price: 1250 }] });
  assert.deepEqual(table.presentation.components[0].rows, [["VoltParts", 1250]]);
  const right = { kind: "info", title: "t", fields: { a: "b" } };
  assert.deepEqual((await normalize(right)).presentation.components[0].fields, { a: "b" });
});
