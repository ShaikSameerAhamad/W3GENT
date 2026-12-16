import { test } from "node:test";
import assert from "node:assert/strict";
import { capabilityTags, CATEGORIES } from "../src/listing-tags.js";

const decl = (caps) => ({ capabilities: Object.fromEntries(caps.map((c) => [c.actionName, c])) });

test("categories are the fixed list, in order", () => {
  assert.deepEqual(CATEGORIES, ["Shopping", "Repair & services", "Travel", "Health", "Finance", "Legal", "Security", "Developer tools", "Other"]);
});

test("action names become words; watchable reads get Live", () => {
  assert.deepEqual(capabilityTags(decl([{ actionName: "reserve_part", effect: "irreversible" }])), ["Reserve part"]);
  assert.deepEqual(capabilityTags(decl([{ actionName: "part_stock", effect: "read", watch: {} }])), ["Live part stock"]);
  // A leading read verb adds nothing to a tag.
  assert.deepEqual(capabilityTags(decl([{ actionName: "get_part_availability", effect: "read", watch: {} }, { actionName: "list-slots", effect: "read" }])), ["Live part availability", "Slots"]);
});

test("at most six, in order, deduped, never empty, never descriptions", () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ actionName: `act_${i}`, effect: "write", description: "SECRET text" }));
  const tags = capabilityTags(decl(many));
  assert.equal(tags.length, 6);
  assert.equal(tags[0], "Act 0");
  assert.ok(tags.every((t) => !t.includes("SECRET")));
  assert.deepEqual(capabilityTags(decl([{ actionName: "Book_Slot", effect: "write" }, { actionName: "book-slot", effect: "write" }, { actionName: "get", effect: "read" }, { actionName: "__", effect: "read" }])), ["Book slot"]);
  assert.deepEqual(capabilityTags(null), []);
});
