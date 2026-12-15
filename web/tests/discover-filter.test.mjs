import { test } from "node:test";
import assert from "node:assert/strict";
import { filterIndex, CATEGORIES } from "../src/lib/app/discover.js";

const e = (name, extra = {}) => ({ name, url: "https://" + name.toLowerCase(), description: "", sources: ["listed"], category: null, capabilities: [], nanda: { listed: false }, ...extra });
const entries = [
  e("VoltParts", { category: "Shopping", capabilities: ["Live part availability", "Reserve part"], description: "Electronics parts" }),
  e("Mendwell", { category: "Repair & services", capabilities: ["Book appointment"] }),
  e("Dir", { sources: ["directory"], description: "A directory site" }),
  e("Nan", { sources: ["directory"], nanda: { listed: true } }),
];

test("search matches name, description and tags", () => {
  assert.deepEqual(filterIndex(entries, { q: "reserve", category: null, source: "all" }).shown.map((x) => x.name), ["VoltParts"]);
  assert.deepEqual(filterIndex(entries, { q: "DIRECTORY site", category: null, source: "all" }).shown.map((x) => x.name), ["Dir"]);
  assert.equal(filterIndex(entries, { q: "  ", category: null, source: "all" }).shown.length, 4);
});

test("a category shows only entries with it; uncategorised is counted", () => {
  const r = filterIndex(entries, { q: "", category: "Shopping", source: "all" });
  assert.deepEqual(r.shown.map((x) => x.name), ["VoltParts"]);
  assert.equal(r.uncategorised, 2);
});

test("sources filter", () => {
  assert.deepEqual(filterIndex(entries, { q: "", category: null, source: "listed" }).shown.map((x) => x.name), ["VoltParts", "Mendwell"]);
  assert.deepEqual(filterIndex(entries, { q: "", category: null, source: "directory" }).shown.map((x) => x.name), ["Dir", "Nan"]);
  assert.deepEqual(filterIndex(entries, { q: "", category: null, source: "nanda" }).shown.map((x) => x.name), ["Nan"]);
});

test("the category list is the fixed one", () => {
  assert.deepEqual(CATEGORIES, ["Shopping", "Repair & services", "Travel", "Health", "Finance", "Legal", "Security", "Developer tools", "Other"]);
});
