// O2 Task 11: the Overview's tiles, delta line, chart series and "Since your last visit", from the
// Worker's analytics answer. Real data only: an empty metric is "—" with its next step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tileValues, deltaLine, chartSeries, sinceLines, otherSitesLine, PALETTE } from "../src/lib/app/analytics.js";

const answer = (over = {}) => ({
  ok: true,
  base: "https://a.example",
  days: 7,
  countingSince: "2026-12-01",
  generatedAt: "2026-12-02T10:00:00.000Z",
  waiting: { rootOnly: false, watching: null, joinedToday: null, items: [], hiddenItems: 0 },
  calls: { total: 0, previousTotal: 0, callers: [], other: { calls: 0, callers: 0 }, byDay: [] },
  alerts: { alerts: null, receipts: null },
  events: [],
  ...over,
});

test("tiles show — and the next step with no data, fewer than 3 under the floor, and the conversion only from 3 alerts", () => {
  const empty = tileValues(answer());
  assert.equal(empty.waiting.value, "—");
  // The watch button ships with differentiator 5; until then the step says how people watch items.
  assert.deepEqual(empty.waiting.next, { label: "How people watch your items", href: "/app/docs#watchable" });
  assert.equal(empty.calls.value, "—");
  assert.deepEqual(empty.calls.next, { label: "Share an action", href: "actions#shares" });
  assert.equal(empty.conversion.value, "—");
  assert.equal(empty.conversion.line, "Fewer than 3 alerts yet");
  assert.deepEqual(empty.conversion.next, { label: "Declare a follow-up action", href: "health#files" });
  const hidden = tileValues(answer({ waiting: { rootOnly: false, watching: null, joinedToday: null, items: [], hiddenItems: 2 } }));
  assert.equal(hidden.waiting.line, "Fewer than 3 people waiting yet");
  const root = tileValues(answer({ waiting: { rootOnly: true, watching: null, joinedToday: null, items: [], hiddenItems: 0 } }));
  assert.equal(root.waiting.line, "Who's waiting is shown for sites at the root of their origin, because watch feeds are declared per origin.");
  const full = tileValues(answer({ waiting: { rootOnly: false, watching: 12, joinedToday: 3, items: [], hiddenItems: 0 }, calls: { total: 31, previousTotal: 0, callers: [], other: { calls: 0, callers: 0 }, byDay: [] }, alerts: { alerts: 8, receipts: null } }));
  assert.equal(full.waiting.value, "12");
  assert.equal(full.waiting.delta, "↑ 3 today");
  assert.equal(full.waiting.next, null);
  assert.equal(full.calls.value, "31");
  assert.equal(full.conversion.value, "—");
  assert.equal(full.conversion.line, "Fewer than 3 receipts from 8 alerts");
  const conv = tileValues(answer({ alerts: { alerts: 8, receipts: 4 } }));
  assert.equal(conv.conversion.value, "50%");
  assert.equal(conv.conversion.line, "4 of 8 alerts");
  assert.equal(conv.conversion.next, null);
});

test("the delta line is up, down or absent", () => {
  assert.equal(deltaLine(31, 26, 7), "↑ 19% vs last week");
  assert.equal(deltaLine(10, 20, 30), "↓ 50% vs last 30 days");
  assert.equal(deltaLine(5, 5, 1), "→ same as yesterday");
  assert.equal(deltaLine(5, 0, 7), null);
});

test("the chart keeps four callers and folds the rest", () => {
  const callers = ["a", "b", "c", "d", "e"].map((c, i) => ({ caller: c, label: c.toUpperCase(), calls: 10 - i }));
  const a = answer({ calls: { total: 0, previousTotal: 0, callers, other: { calls: 2, callers: 1 }, byDay: [{ day: "2026-12-01", parts: [{ caller: "a", n: 3 }, { caller: "e", n: 1 }, { caller: "other", n: 2 }] }, { day: "2026-12-02", parts: [] }] } });
  const c = chartSeries(a, PALETTE);
  assert.deepEqual(c.legend.map((l) => l.label), ["A", "B", "C", "D", "Other sites"]);
  assert.deepEqual(c.legend.map((l) => l.color), [...PALETTE.slice(0, 4), "#5f6570"]);
  assert.equal(c.days[0].total, 6);
  assert.deepEqual(c.days[0].parts.map((p) => [p.label, p.n]), [["A", 3], ["Other sites", 3]]);
  assert.equal(c.days[1].total, 0);
  assert.equal(c.days[0].label, "Tue 1");
  assert.equal(c.max, 6);
});

test("since lines are newest first, at most 5, and only after the last visit", () => {
  const ev = (kind, detail, at) => ({ kind, detail, at });
  const events = [
    ev("files_changed", {}, "2026-12-02T09:00:00.000Z"),
    ev("waiting_milestone", { item: "BAT-1", mark: 10, previous: 3 }, "2026-12-02T08:00:00.000Z"),
    ev("new_caller", { caller: "mendwell-agentic.vercel.app" }, "2026-12-02T07:00:00.000Z"),
    ev("check_failing", { check: "manifest_cors" }, "2026-12-02T06:00:00.000Z"),
    ev("new_caller", { caller: "w3gent.vercel.app" }, "2026-12-02T05:00:00.000Z"),
    ev("files_changed", {}, "2026-12-02T04:00:00.000Z"),
    ev("files_changed", {}, "2026-11-30T04:00:00.000Z"),
  ];
  assert.deepEqual(sinceLines(events, "2026-12-01T00:00:00.000Z"), [
    "Your site's files changed",
    "BAT-1 reached 10 people waiting",
    "A new site called you: mendwell-agentic.vercel.app",
    "Other sites can read the manifest started failing",
    "A new site called you: W3GENT",
  ]);
  assert.deepEqual(sinceLines(events, "2026-12-02T07:30:00.000Z"), ["Your site's files changed", "BAT-1 reached 10 people waiting"]);
  assert.equal(sinceLines(events, null).length, 5);
});

// O2 final review: an "Alert → receipt" rate is never made up.
test("with 3 or more alerts but fewer than 3 receipts the conversion is — and says why", () => {
  const t = tileValues(answer({ alerts: { alerts: 5, receipts: null } }));
  assert.equal(t.conversion.value, "—");
  assert.equal(t.conversion.line, "Fewer than 3 receipts from 5 alerts");
  assert.equal(t.conversion.next, null);
  const root = tileValues(answer({ waiting: { rootOnly: true, watching: null, joinedToday: null, items: [], hiddenItems: 0 } }));
  assert.equal(root.conversion.line, "Shown for sites at the root of their origin");
  assert.equal(root.conversion.next, null);
});

test("a receipt's evidence line names the watched field", async () => {
  const { evidenceLine } = await import("../src/lib/app/analytics.js");
  assert.equal(evidenceLine({ field: "price", evidence: { value: 849, revision: "7", sourceTime: "2026-12-02T10:00:00.000Z", declarationHash: "a".repeat(64) } }), "Seen at confirm: price 849 · revision 7 · source time 2026-12-02T10:00:00.000Z · declaration aaaaaaaaaaaa");
  assert.equal(evidenceLine({ field: null, evidence: { value: null, revision: null, sourceTime: null, declarationHash: null } }), "Seen at confirm: value not recorded");
  assert.equal(evidenceLine({ field: "stock", evidence: null }), null);
});

test("the Calls tile names the hook once it reports, and small groups are worded for one or many", () => {
  assert.equal(tileValues(answer()).calls.source, "Through W3GENT");
  const hooked = answer({ calls: { total: 4, previousTotal: 0, callers: [], other: { calls: 0, callers: 0 }, byDay: [], hook: { installed: true, lastReportAt: null, droppedToday: false } } });
  assert.equal(tileValues(hooked).calls.source, "Through W3GENT and your hook");
  assert.equal(tileValues(hooked).calls.line, "calls counted");
  assert.equal(otherSitesLine(1), "1 site with fewer than 3 calls");
  assert.equal(otherSitesLine(2), "2 sites with fewer than 3 calls each");
});
