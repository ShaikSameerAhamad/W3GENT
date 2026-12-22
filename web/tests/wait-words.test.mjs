import { test } from "node:test";
import assert from "node:assert/strict";
import { waitTitle, whenWords, nowWords, fieldWords, itemWords, pairStart } from "../src/lib/app/wait-words.js";
import { waitExamples } from "../src/lib/app/wait.js";

test("a wait's title is in plain words, never the feed's field names", () => {
  assert.equal(waitTitle({ itemValue: "SCR-PXL7A-01", field: "stock", op: "gt", value: 0 }), "Zorvane 7A screen back in stock");
  assert.equal(waitTitle({ itemValue: "screen", field: "days_to_next_slot", op: "lte", value: 2 }), "Screen: a slot within 2 days");
  assert.equal(waitTitle({ itemValue: "screen", field: "days_to_next_slot", op: "lt", value: 2 }), "Screen: a slot within 1 day");
  assert.equal(waitTitle({ itemValue: "screen", field: "days_to_next_slot", op: "lte", value: 0 }), "Screen: a slot today");
  assert.equal(waitTitle({ itemValue: "BAT-1", field: "unit_price", op: "lt", value: 900 }), "BAT-1: unit price less than 900");
  assert.equal(waitTitle({ itemValue: "BAT-1", field: "stock", op: "gte", value: 5 }), "BAT-1: stock at least 5");
  assert.equal(waitTitle({ itemValue: "SCR-PXL7A-01", field: "stock", op: "gte", value: 1 }), "Zorvane 7A screen back in stock");
});

test("the days wording is only for a deadline: more days away is said as a number", () => {
  assert.equal(waitTitle({ itemValue: "screen", field: "days_to_next_slot", op: "gt", value: 3 }), "Screen: days to next slot more than 3");
});

test("the condition alone, for a list that names the item", () => {
  assert.equal(whenWords({ field: "stock", op: "gt", value: 0 }), "back in stock");
  assert.equal(whenWords({ field: "stock", op: "gte", value: 5 }), "stock at least 5");
  assert.equal(whenWords({ field: "days_to_next_slot", op: "lte", value: 2 }), "a slot within 2 days");
});

test("the value now, in words", () => {
  assert.equal(nowWords("stock", 0), "sold out");
  assert.equal(nowWords("stock", 5), "5 in stock");
  assert.equal(nowWords("days_to_next_slot", 0), "a slot today");
  assert.equal(nowWords("days_to_next_slot", 1), "next slot in 1 day");
  assert.equal(nowWords("days_to_next_slot", 3), "next slot in 3 days");
  assert.equal(nowWords("unit_price", 2490), "unit price 2490");
  assert.equal(fieldWords("days_to_next_slot"), "days to next slot");
});

test("item names: known parts by name, plain ids with a capital, codes as they are", () => {
  assert.equal(itemWords("SCR-PXL7A-01"), "Zorvane 7A screen");
  assert.equal(itemWords("battery"), "Battery");
  assert.equal(itemWords("BAT-S22-01"), "BAT-S22-01");
});

test("the two-shop wait starts filled in: the sold-out screen and a screen repair slot", () => {
  const ex = waitExamples();
  const caps = [
    { id: "cap_m", bridgeUrl: "https://mendwell-agentic.vercel.app/bridge/x.html", watch: { safe_fields: [{ name: "days_to_next_slot", type: "integer" }] } },
    { id: "cap_v", bridgeUrl: "https://voltparts-agentic.vercel.app/bridge/x.html", watch: { safe_fields: [{ name: "stock", type: "integer" }] } },
  ];
  assert.deepEqual(pairStart(caps, ex), [
    { capabilityId: "cap_v", itemValue: "SCR-PXL7A-01", field: "stock", op: "gt", value: "0" },
    { capabilityId: "cap_m", itemValue: "screen", field: "days_to_next_slot", op: "lte", value: "2" },
  ]);
  assert.equal(pairStart([caps[0]], ex), null);
  // A site that no longer shares that number leaves the form empty rather than half right.
  assert.equal(pairStart([{ ...caps[0], watch: { safe_fields: [] } }, caps[1]], ex), null);
});
