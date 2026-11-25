import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OPS, CADENCES, parseCondition, evaluate, readFeedItem, validCadence, nextDue, isStale, dedupeKey, describe } from "../src/watch-core.js";

const VOLT = JSON.parse(readFileSync(new URL("../../community/examples/voltparts.w3gent.json", import.meta.url), "utf8"));
const DECL = VOLT.capabilities[0].watch;
// The live VoltParts feed's shape (25 Nov): items carry their own revision; the feed carries updatedAt.
const FEED = JSON.stringify({ ok: true, currency: "INR", demo: true, revision: 6, updatedAt: "2026-11-25T05:19:23.285Z", items: [
  { sku: "BAT-OP11-01", stock: 9, price: 1390, deviceId: "OP11", category: "Battery", revision: 3 },
  { sku: "BAT-PXL7A-01", stock: 0, price: 1250, deviceId: "PXL7A", category: "Battery", revision: 4 },
] });

test("conditions accept the five ops on a numeric safe field only", () => {
  assert.deepEqual(OPS, { gt: ">", gte: ">=", equals: "==", lte: "<=", lt: "<" });
  for (const op of Object.keys(OPS)) assert.deepEqual(parseCondition({ field: "stock", op, value: 0 }, DECL), { ok: true, condition: { field: "stock", op, value: 0 } });
  assert.equal(parseCondition({ field: "price", op: "lt", value: 999.5 }, DECL).ok, true);
  assert.deepEqual(parseCondition({ field: "deviceId", op: "equals", value: 1 }, DECL), { ok: false, reason: "field_not_watchable" });
  assert.deepEqual(parseCondition({ field: "secret", op: "gt", value: 0 }, DECL), { ok: false, reason: "field_not_watchable" });
  const strField = { ...DECL, safe_fields: [{ name: "label", type: "string" }] };
  assert.deepEqual(parseCondition({ field: "label", op: "equals", value: 1 }, strField), { ok: false, reason: "field_not_watchable" });
  for (const bad of [{ field: "stock", op: "contains", value: 0 }, { field: "stock", op: "gt", value: "0" }, { field: "stock", op: "gt", value: Infinity }, { field: "stock", op: "gt" }, null, { field: "stock", op: "gt", value: 0, extra: 1 }]) {
    assert.deepEqual(parseCondition(bad, DECL), { ok: false, reason: "invalid_watch" }, JSON.stringify(bad));
  }
});

test("evaluate compares numbers exactly at the boundary", () => {
  const c = (op, value) => ({ field: "stock", op, value });
  assert.equal(evaluate(c("gt", 0), 0), false);
  assert.equal(evaluate(c("gt", 0), 1), true);
  assert.equal(evaluate(c("gte", 1), 1), true);
  assert.equal(evaluate(c("gte", 1), 0), false);
  assert.equal(evaluate(c("equals", 1), 1), true);
  assert.equal(evaluate(c("equals", 1), 0), false);
  assert.equal(evaluate(c("lte", 0), 0), true);
  assert.equal(evaluate(c("lte", 0), 1), false);
  assert.equal(evaluate(c("lt", 1), 0), true);
  assert.equal(evaluate(c("lt", 1), 1), false);
});

test("readFeedItem finds the item in an items feed and in a bare array, with revision and time precedence", () => {
  assert.deepEqual(readFeedItem(FEED, "sku", "BAT-PXL7A-01", "stock"), { ok: true, value: 0, revision: "4", sourceTime: "2026-11-25T05:19:23.285Z" });
  const bare = JSON.stringify([{ sku: "A", stock: 2, updatedAt: "2026-11-25T01:00:00Z" }]);
  assert.deepEqual(readFeedItem(bare, "sku", "A", "stock"), { ok: true, value: 2, revision: null, sourceTime: "2026-11-25T01:00:00Z" });
  const feedRev = JSON.stringify({ revision: 9, items: [{ sku: "A", stock: 1 }] });
  assert.deepEqual(readFeedItem(feedRev, "sku", "A", "stock"), { ok: true, value: 1, revision: "9", sourceTime: null });
});

test("a missing item, a missing field, a non-number value or bad JSON are refused", () => {
  assert.deepEqual(readFeedItem(FEED, "sku", "NOPE", "stock"), { ok: false, reason: "item_not_found" });
  assert.deepEqual(readFeedItem(FEED, "sku", "BAT-PXL7A-01", "missing"), { ok: false, reason: "field_missing" });
  assert.deepEqual(readFeedItem(JSON.stringify({ items: [{ sku: "A", stock: "3" }] }), "sku", "A", "stock"), { ok: false, reason: "field_missing" });
  assert.deepEqual(readFeedItem("{not json", "sku", "A", "stock"), { ok: false, reason: "invalid_feed" });
  assert.deepEqual(readFeedItem(JSON.stringify({ items: "x" }), "sku", "A", "stock"), { ok: false, reason: "invalid_feed" });
  assert.deepEqual(readFeedItem(JSON.stringify({ items: [null, { sku: "A", stock: 1 }] }), "sku", "A", "stock").ok, true);
});

test("cadence must be one of the four and at least the provider's minimum", () => {
  assert.deepEqual(CADENCES, [60, 300, 900, 3600]);
  assert.equal(validCadence(60, 60), true);
  assert.equal(validCadence(60, 300), false);
  assert.equal(validCadence(300, 300), true);
  assert.equal(validCadence(120, 60), false);
  assert.equal(validCadence(3600, 60), true);
});

test("backoff doubles to the cap; stale is three cadences", () => {
  const t0 = Date.parse("2026-11-25T10:00:00.000Z");
  assert.equal(nextDue(t0, 60, 0), "2026-11-25T10:01:00.000Z");
  assert.equal(nextDue(t0, 60, 1), "2026-11-25T10:02:00.000Z");
  assert.equal(nextDue(t0, 60, 3), "2026-11-25T10:08:00.000Z");
  assert.equal(nextDue(t0, 900, 5), "2026-11-25T11:00:00.000Z", "capped at an hour");
  assert.equal(nextDue(t0, 60, 99), "2026-11-25T10:32:00.000Z", "2^5 at most");
  assert.equal(isStale("2026-11-25T09:57:00.000Z", 60, t0), false);
  assert.equal(isStale("2026-11-25T09:56:59.000Z", 60, t0), true);
  assert.equal(isStale(null, 60, t0), true);
});

test("the dedupe key prefers revision, then source time, then the check time", () => {
  assert.equal(dedupeKey({ revision: "7", sourceTime: "t", checkedAt: "c" }), "rev:7");
  assert.equal(dedupeKey({ revision: null, sourceTime: "t", checkedAt: "c" }), "time:t");
  assert.equal(dedupeKey({ revision: null, sourceTime: null, checkedAt: "c" }), "check:c");
});

test("describe says the condition in plain words", () => {
  assert.deepEqual(describe({ providerName: "VoltParts", itemValue: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0 }), { title: "VoltParts: BAT-PXL7A-01 stock > 0", condition: "stock > 0" });
});
