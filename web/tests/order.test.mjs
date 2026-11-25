import { test } from "node:test";
import assert from "node:assert/strict";
import { shuffleWithSeed, applyFilters, whyHere } from "../src/lib/agentic/order.js";

const entry = (i, over = {}) => ({
  name: `Site ${i}`,
  url: `https://s${i}.example`,
  networkUrls: [`https://s${i}.example/net`],
  description: `About ${i}`,
  sources: ["directory"],
  ownerVerified: false,
  verifiedAt: null,
  filesCheckedAt: null,
  filesCheck: null,
  nanda: { listed: false, domainVerified: false },
  ...over,
});
const twenty = Array.from({ length: 20 }, (_, i) => entry(i));
const urls = (list) => list.map((e) => e.url);

test("the same seed gives the same order whatever the input order", () => {
  const a = shuffleWithSeed(twenty, "seed-one");
  const b = shuffleWithSeed([...twenty].reverse(), "seed-one");
  assert.deepEqual(urls(a), urls(b));
  assert.equal(a.length, 20);
  assert.deepEqual(new Set(urls(a)), new Set(urls(twenty)), "nothing lost or duplicated");
});

test("different seeds give different orders, and the input isn't sorted by name", () => {
  const a = urls(shuffleWithSeed(twenty, "seed-one"));
  const b = urls(shuffleWithSeed(twenty, "seed-two"));
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, urls(twenty));
});

test("filters remove but never reorder", () => {
  const mixed = twenty.map((e, i) => (i % 3 === 0 ? { ...e, sources: ["listed"], ownerVerified: true } : e));
  const ordered = shuffleWithSeed(mixed, "s");
  const listed = applyFilters(ordered, { source: "listed" });
  assert.ok(listed.length > 0 && listed.every((e) => e.sources.includes("listed")));
  assert.deepEqual(urls(listed), urls(ordered).filter((u) => listed.some((e) => e.url === u)), "relative order kept");
  assert.deepEqual(urls(applyFilters(ordered, { verifiedOnly: true })), urls(listed));
  assert.deepEqual(urls(applyFilters(ordered, { text: "about 1" })).sort(), urls(ordered.filter((e) => /About 1/i.test(e.description))).sort());
  assert.deepEqual(urls(applyFilters(ordered, { text: "S5.EXAMPLE" })), ["https://s5.example"], "case-insensitive on url");
  assert.deepEqual(applyFilters(ordered, {}), ordered);
});

test("whyHere lists every true fact and nothing else", () => {
  assert.deepEqual(whyHere(entry(1)), ["In the official directory"]);
  const full = entry(2, {
    sources: ["directory", "listed"],
    ownerVerified: true,
    verifiedAt: "2026-11-25T10:00:00.000Z",
    filesCheck: "passed",
    filesCheckedAt: "2026-11-25T11:00:00.000Z",
    nanda: { listed: true, domainVerified: true },
  });
  assert.deepEqual(whyHere(full), ["In the official directory", "Listed by its verified owner (25 Nov 2026)", "Files checked by W3GENT's server (25 Nov 2026)", "Also in NANDA Index (domain verified)"]);
  assert.deepEqual(whyHere(entry(3, { nanda: { listed: true, domainVerified: false } })), ["In the official directory", "Also in NANDA Index"]);
});

// Plan 4 review: a visitor whose browser blocks storage still gets a private order, not a shared one.
test("without storage the seed is random for this page, never a shared constant", async () => {
  const { orderSeed } = await import("../src/lib/agentic/order.js?nostorage=" + Date.now());
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  try {
    const a = orderSeed();
    assert.match(a, /^[0-9a-f]{32}$/);
    assert.equal(orderSeed(), a, "stable within the page");
    assert.notEqual(orderSeed({ replace: true }), a, "Shuffle again still works");
  } finally {
    globalThis.localStorage = saved;
  }
});
