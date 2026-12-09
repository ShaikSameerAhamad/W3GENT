// O1 Task 2: where /app takes a person, and the command palette's items.
import { test } from "node:test";
import assert from "node:assert/strict";
import { frontDoor } from "../src/lib/app/front-door.js";
import { buildCommands, filterCommands } from "../src/lib/app/commands.js";

const s = (id, verified) => ({ id, verified, networkName: id.replace("site_", ""), origin: "https://" + id + ".example" });
const V = s("site_aaaaaaaaaaaa", true);
const V2 = s("site_bbbbbbbbbbbb", true);
const F = s("site_cccccccccccc", false);

test("a verified last site wins", () => {
  assert.deepEqual(frontDoor({ sites: [V, V2, F], lastSiteId: V2.id, hasWatches: true }), { kind: "site", siteId: V2.id });
});
test("a verified site wins over watches and over a followed last site", () => {
  assert.deepEqual(frontDoor({ sites: [F, V], lastSiteId: F.id, hasWatches: true }), { kind: "site", siteId: V.id });
});
test("watches win over followed sites", () => {
  assert.deepEqual(frontDoor({ sites: [F], lastSiteId: F.id, hasWatches: true }), { kind: "inbox" });
});
// O2: the Inbox is the watcher's front door (design §5 rule 2).
test("watches or receipts send the front door to the inbox", () => {
  assert.deepEqual(frontDoor({ sites: [], lastSiteId: null, hasWatches: true, hasReceipts: false }), { kind: "inbox" });
  assert.deepEqual(frontDoor({ sites: [F], lastSiteId: null, hasWatches: false, hasReceipts: true }), { kind: "inbox" });
  assert.deepEqual(frontDoor({ sites: [V], lastSiteId: null, hasWatches: true, hasReceipts: true }), { kind: "site", siteId: V.id });
});
test("a followed last site, else the first followed site", () => {
  const F2 = s("site_dddddddddddd", false);
  assert.deepEqual(frontDoor({ sites: [F, F2], lastSiteId: F2.id, hasWatches: false }), { kind: "site", siteId: F2.id });
  assert.deepEqual(frontDoor({ sites: [F, F2], lastSiteId: null, hasWatches: false }), { kind: "site", siteId: F.id });
});
test("a stale last id falls through", () => {
  assert.deepEqual(frontDoor({ sites: [F], lastSiteId: "site_000000000000", hasWatches: false }), { kind: "site", siteId: F.id });
  assert.deepEqual(frontDoor({ sites: [], lastSiteId: "site_000000000000", hasWatches: false }), { kind: "onboarding" });
});
test("nothing yet is onboarding", () => {
  assert.deepEqual(frontDoor({ sites: [], lastSiteId: null, hasWatches: false }), { kind: "onboarding" });
});

test("commands list the open site's pages, the app's pages and every site", () => {
  const items = buildCommands({ sites: [V, F], currentSiteId: V.id });
  const hrefs = items.map((i) => i.href);
  assert.ok(hrefs.includes(`/app/s/${V.id}`));
  assert.ok(hrefs.includes(`/app/s/${V.id}/actions`));
  assert.ok(hrefs.includes(`/app/s/${V.id}/health`));
  for (const h of ["/app/inbox", "/app/watches", "/app/receipts", "/app/discover", "/app/compare", "/app/docs", "/app/settings", `/app/s/${V.id}/waiting`, `/app/s/${V.id}/callers`]) assert.ok(hrefs.includes(h), h);
  assert.ok(hrefs.includes(`/app/s/${F.id}`));
  assert.equal(new Set(items.map((i) => i.id)).size, items.length, "ids are unique");
  assert.ok(!buildCommands({ sites: [], currentSiteId: null }).some((i) => i.href.startsWith("/app/s/")));
});
test("filtering matches every word, ignores case, and keeps the order", () => {
  const items = buildCommands({ sites: [V, F], currentSiteId: V.id });
  assert.equal(filterCommands(items, "").length, items.length);
  const h = filterCommands(items, "HEALTH");
  assert.ok(h.length >= 1 && h.every((i) => /health/i.test(i.label + " " + i.hint)));
  assert.deepEqual(filterCommands(items, "open cccc").map((i) => i.href), [`/app/s/${F.id}`]);
  assert.deepEqual(filterCommands(items, "zzzz"), []);
});

test("the command palette opens the workspace dashboard, with or without a site", () => {
  for (const sites of [[], [V, F]]) assert.ok(buildCommands({ sites, currentSiteId: null }).some((i) => i.href === "/app/overview" && i.label === "Dashboard"));
});
