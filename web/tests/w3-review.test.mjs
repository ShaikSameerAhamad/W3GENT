// 21 Dec 2026 (owner's test 6): W3GENT's chat asked with the runtime's raw "Review actions" box
// (JSON, "irreversible", "Confirm actionsCancel"). It now asks in plain words.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { describe } from "../agent/w3-review.js";

const item = (action, args) => ({ action, origin: "https://w3gent.vercel.app", effect: "irreversible", description: "x", arguments: args });

test("a watch is described in plain words, with no JSON and no 'irreversible'", () => {
  const d = describe([item("watch_provider", { provider: "VoltParts", item: "SCR-PXL7A-01", field: "stock", op: "gte", value: 1 })]);
  assert.equal(d.title, "Start a watch");
  assert.deepEqual(d.rows, [["Shop", "VoltParts"], ["Item", "Zorvane 7A screen (SCR-PXL7A-01)"], ["Tell you when", "It's back in stock"]]);
  assert.equal(d.confirm, "Start watch");
  assert.match(d.note, /alerts you once/);
  assert.doesNotMatch(JSON.stringify(d), /irreversible|\{\\"/);
});

test("every condition reads as a sign", () => {
  const when = (op) => describe([item("watch_provider", { provider: "P", item: "I", field: "days_to_next_slot", op, value: 2 })]).rows[2][1];
  assert.deepEqual(["gt", "gte", "equals", "lte", "lt"].map(when), ["days to next slot > 2", "days to next slot ≥ 2", "days to next slot = 2", "days to next slot ≤ 2", "days to next slot < 2"]);
});

test("stock conditions read as people say them, without changing what is agreed to", () => {
  const when = (op, value) => describe([item("watch_provider", { provider: "P", item: "I", field: "stock", op, value })]).rows[2][1];
  assert.deepEqual([when("gt", 0), when("gte", 1), when("gte", 3), when("gt", 2), when("gte", 0)], ["It's back in stock", "It's back in stock", "3 or more are in stock", "stock > 2", "stock ≥ 0"]);
});

test("other actions get their own title and button, and plain rows", () => {
  const p = describe([item("pause_watch", { watchId: "wat_0123456789ab" })]);
  assert.deepEqual([p.title, p.confirm, p.rows], ["Pause this watch", "Pause watch", [["Watch id", "wat_0123456789ab"]]]);
  const u = describe([item("some_new_action", { siteName: "Shop", count: 2 })]);
  assert.deepEqual([u.title, u.confirm, u.rows], ["Some new action", "Confirm", [["Site name", "Shop"], ["Count", "2"]]]);
});

test("W3GENT's chat uses it instead of the raw box", () => {
  const patch = fs.readFileSync(new URL("../agent/patches/patch-chat.mjs", import.meta.url), "utf8");
  assert.match(patch, /engine\.onActionConfirm = items => review\(items\);/);
  assert.match(patch, /"w3-review\.js"/);
});

test("the card is centred over a dimmed page, with no focus box on its title", () => {
  const src = fs.readFileSync(new URL("../agent/w3-review.js", import.meta.url), "utf8");
  assert.match(src, /margin:auto;inset:0/);
  assert.match(src, /outline:none/);
  assert.match(src, /::backdrop/);
});
