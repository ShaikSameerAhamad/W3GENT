// Owner's test 8 (22 Dec 2026): Compare picked VoltParts (parts) and Mendwell (repairs), which
// don't offer the same service. Compare says so, and only when both sites' categories are known.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { differentJobs, categoryOf } from "../src/lib/app/compare-fit.js";

const index = [
  { url: "https://voltparts-agentic.vercel.app", category: "Shopping" },
  { url: "https://mendwell-agentic.vercel.app", category: "Repair & services" },
  { url: "https://other.example", category: null },
];

test("a site's category comes from the open index by origin", () => {
  assert.equal(categoryOf(index, "https://voltparts-agentic.vercel.app"), "Shopping");
  assert.equal(categoryOf(index, "https://other.example"), null);
  assert.equal(categoryOf(index, "https://unknown.example"), null);
  assert.equal(categoryOf(null, "https://voltparts-agentic.vercel.app"), null);
});

test("sites in different categories do different jobs", () => {
  const d = differentJobs([{ name: "VoltParts", category: "Shopping" }, { name: "Mendwell", category: "Repair & services" }]);
  assert.equal(d, "VoltParts (Shopping) and Mendwell (Repair & services) don't offer the same service, so their answers aren't a like-for-like choice.");
});

test("same category, or a category that isn't known, claims nothing", () => {
  assert.equal(differentJobs([{ name: "A", category: "Shopping" }, { name: "B", category: "Shopping" }]), null);
  assert.equal(differentJobs([{ name: "A", category: "Shopping" }, { name: "B", category: null }]), null);
  assert.equal(differentJobs([{ name: "A", category: "Shopping" }]), null);
});

test("three sites with mixed categories are named in one sentence", () => {
  const d = differentJobs([{ name: "A", category: "Shopping" }, { name: "B", category: "Shopping" }, { name: "C", category: "Travel" }]);
  assert.equal(d, "A (Shopping), B (Shopping) and C (Travel) don't offer the same service, so their answers aren't a like-for-like choice.");
});

test("Compare shows sites by name, gives each 90 s, and warns when jobs differ", () => {
  const page = fs.readFileSync(new URL("../src/app/(shell)/app/compare/page.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /\{s\.networkName\}|name: s\.networkName|siteName: s\.networkName/);
  assert.match(page, /deadlineMs: 90000/);
  assert.match(page, /differentJobs\(/);
  assert.match(page, /Compare works best for sites that offer the same service/);
});

test("Compare is reached from Discover, not the main menu", () => {
  const side = fs.readFileSync(new URL("../src/components/shell/Sidebar.tsx", import.meta.url), "utf8");
  const shell = fs.readFileSync(new URL("../src/components/shell/AppShell.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(side, /<NavLink item=\{m\.compare\} \/>/);
  assert.doesNotMatch(shell, /m\.compare/);
  assert.match(side, /discover: \{.*active: on\("\/app\/discover", "\/app\/compare"\)/);
  assert.doesNotMatch(side, /compare: \{ href/);
  const discover = fs.readFileSync(new URL("../src/app/(shell)/app/discover/page.tsx", import.meta.url), "utf8");
  assert.match(discover, /Compare similar sites/);
});

test("after adding the example sites, Compare selects them instead of leaving none chosen", () => {
  const page = fs.readFileSync(new URL("../src/app/(shell)/app/compare/page.tsx", import.meta.url), "utf8");
  assert.match(page, /await reload\(\);\r?\n\s*setChosen\(null\);/);
});
