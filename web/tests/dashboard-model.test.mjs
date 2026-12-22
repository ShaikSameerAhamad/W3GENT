import { test } from "node:test";
import assert from "node:assert/strict";
import { dashboardModel } from "../src/lib/app/dashboard.js";

const alert = (id, at, extra = {}) => ({ kind: "alert", id, watchId: "w_" + id, title: "Zorvane 7A battery back in stock", provider: "VoltParts", field: "stock", observed: 3, startedFrom: null, createdAt: at, seen: false, waiting: false, url: `/app/waits/w_${id}/alert/${id}`, ...extra });
const receipt = (id, at) => ({ kind: "receipt", id, provider: "VoltParts", summary: "1 × battery", reference: "R-1", status: "confirmed", createdAt: at, url: "/app/receipts#" + id });
const watch = (id, status) => ({ id, status });
const site = (id, verified) => ({ id, verified, networkName: id, networkUrl: "https://x/" + id, origin: "https://x" });
const base = { inbox: { ok: true, unread: 0, waiting: [], latest: [] }, watches: [], receipts: [], sites: [], siteEvents: [], lastVisit: null, tourDone: false, dismissedGetStarted: false };

test("a new workspace is empty, with nothing new", () => {
  const m = dashboardModel(base);
  assert.equal(m.empty, true);
  assert.deepEqual(m.counts, { waitsRunning: 0, needsYou: 0, receipts: 0, mySites: 0 });
  assert.equal(m.callout, null);
  assert.deepEqual(m.since, []);
  assert.deepEqual(m.getStarted.items.map((i) => [i.key, i.done]), [["wait", false], ["confirm", false], ["tour", false], ["site", false]]);
  assert.equal(m.getStarted.show, true);
});

test("counts come from the records: active waits, waiting alerts, receipts, verified sites", () => {
  const waiting = [alert("a2", "2026-12-15T10:00:00Z", { waiting: true }), alert("a1", "2026-12-14T10:00:00Z", { waiting: true })];
  const m = dashboardModel({ ...base, inbox: { ok: true, unread: 2, waiting, latest: waiting }, watches: [watch("w1", "active"), watch("w2", "paused"), watch("w3", "active")], receipts: [{ id: "r1" }], sites: [site("s1", true), site("s2", false)] });
  assert.deepEqual(m.counts, { waitsRunning: 2, needsYou: 2, receipts: 1, mySites: 1 });
  assert.equal(m.callout.id, "a2");
  assert.equal(m.empty, false);
});

test("since your last visit merges alerts, receipts and site events, newest first, at most 8", () => {
  const latest = [alert("a1", "2026-12-15T09:00:00Z"), receipt("r1", "2026-12-15T11:00:00Z")];
  const siteEvents = [{ siteId: "s1", siteName: "Mendwell Repair", events: [{ kind: "files_changed", detail: {}, at: "2026-12-15T10:00:00Z" }] }];
  const m = dashboardModel({ ...base, inbox: { ok: true, unread: 0, waiting: [], latest }, siteEvents, lastVisit: "2026-12-15T09:30:00Z" });
  assert.deepEqual(m.since.map((s) => [s.kind, s.at, s.isNew]), [["receipt", "2026-12-15T11:00:00Z", true], ["site", "2026-12-15T10:00:00Z", true], ["alert", "2026-12-15T09:00:00Z", false]]);
  assert.equal(m.since[1].title, "Mendwell Repair: Your site's files changed");
  assert.equal(m.since[1].href, "/app/s/s1");
  const many = Array.from({ length: 12 }, (_, i) => alert("x" + i, `2026-12-0${(i % 9) + 1}T00:00:00Z`));
  assert.equal(dashboardModel({ ...base, inbox: { ok: true, unread: 0, waiting: [], latest: many } }).since.length, 8);
  assert.ok(dashboardModel({ ...base, inbox: { ok: true, unread: 0, waiting: [], latest } }).since.every((s) => s.isNew === false), "no last visit: nothing marked new");
});

test("get started reads real state and hides when done or dismissed", () => {
  const done = dashboardModel({ ...base, watches: [watch("w1", "active")], receipts: [{ id: "r1" }], sites: [site("s1", true)], tourDone: true });
  assert.ok(done.getStarted.items.every((i) => i.done));
  assert.equal(done.getStarted.show, false);
  const half = dashboardModel({ ...base, watches: [watch("w1", "paused")], sites: [site("s1", false)] });
  assert.deepEqual(half.getStarted.items.map((i) => i.done), [true, false, false, false], "a followed site isn't one you run");
  assert.equal(dashboardModel({ ...base, dismissedGetStarted: true }).getStarted.show, false);
});
