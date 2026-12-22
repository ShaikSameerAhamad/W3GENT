// Plan 7 Task 3: the start_watch window's logic (the DOM is a separate render function).
import { test } from "node:test";
import assert from "node:assert/strict";
import { StartWatch, CANCELLED, UNKNOWN } from "../src/lib/agentic/start-watch.js";

const MENDWELL = "https://mendwell-agentic.vercel.app";
const ARGS = { provider: "https://voltparts-agentic.vercel.app", item: "BAT-PXL7A-01", field: "stock", op: "gt", value: 0, cadence: 300 };
const DRAFT = { provider: { name: "VoltParts", origin: ARGS.provider }, item: ARGS.item, field: "stock", op: "gt", value: 0, cadence: 300, current: { value: 0, revision: "4", sourceTime: "2026-11-26T05:00:00Z" }, trueNow: false, followupAction: "reserve_part", describe: { title: "VoltParts: BAT-PXL7A-01 stock > 0", condition: "stock > 0" } };
const WATCH = { id: "wat_0123456789ab", feedUrl: "https://voltparts-agentic.vercel.app/api/public/availability.json", describe: DRAFT.describe, requestedBy: "mendwell-agentic.vercel.app" };

// A fake W3GENT backend: route → [status, body] (or a function, or "throw").
function backend(routes) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || "GET", body: init.body ? JSON.parse(init.body) : undefined });
    const r = routes[`${init.method || "GET"} ${url}`];
    const v = await (typeof r === "function" ? r(calls) : r);
    if (v === "throw") throw new TypeError("network down");
    if (!v) return new Response("{}", { status: 404 });
    return new Response(JSON.stringify(v[1]), { status: v[0], headers: { "content-type": "application/json" } });
  };
  return { calls, fetchImpl };
}
const happy = (over = {}) => ({
  "POST /api/workspace/ensure": [200, { ok: true, workspaceId: "ws_1", created: false }],
  "POST /api/watches/external/draft": [200, { ok: true, draft: DRAFT }],
  "POST /api/watches/external": [200, { ok: true, watch: WATCH }],
  ...over,
});
// A fake window: records what was shown and lets the test press the buttons.
function fakeRender() {
  const ui = { spec: null, handlers: null, done: null, errors: [] };
  ui.render = (spec, handlers) => {
    ui.spec = spec;
    ui.handlers = handlers;
    return { showDone: (d, onClose) => { ui.done = d; ui.close = onClose; }, showError: (m, opts) => ui.errors.push({ m, ...opts }) };
  };
  return ui;
}
const pushFake = (state = "off", sub = { ok: true, id: "psb_1" }) => {
  const p = { calls: [], state: async () => state, subscribe: async () => (p.calls.push("subscribe"), sub) };
  return p;
};
const ctx = { callerOrigin: MENDWELL };
const shown = async (ui) => {
  for (let i = 0; i < 50 && !ui.handlers; i++) await new Promise((r) => setTimeout(r, 1));
};

test("a fresh browser gets a workspace in the window", async () => {
  let n = 0;
  const b = backend(happy({ "POST /api/workspace/ensure": () => (++n === 1 ? [200, { ok: true, pending: true }] : [200, { ok: true, workspaceId: "ws_1", created: true }]) }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake(), holdMs: 1, host: "w3gent.vercel.app" });
  await shown(ui);
  assert.equal(b.calls.filter((c) => c.url === "/api/workspace/ensure").length, 2);
  assert.ok(ui.spec, "the form is shown");
  ui.handlers.onCancel();
  await p;
});

test("no cookie refuses with the cookie sentence and creates nothing", async () => {
  const b = backend(happy({ "POST /api/workspace/ensure": [200, { ok: true, pending: true }] }));
  const ui = fakeRender();
  const r = await StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake(), host: "w3gent.vercel.app" });
  assert.deepEqual(r, { ok: false, code: "workspace_unavailable", reason: "W3GENT needs a first-party cookie to keep your watch. Allow cookies for w3gent.vercel.app, then try again." });
  assert.equal(ui.spec, null, "no form");
  assert.equal(b.calls.some((c) => c.url.startsWith("/api/watches")), false);
});

test("a provider that declares nothing, a private origin or a missing item is refused before any form", async () => {
  for (const reason of ["not_watchable", "invalid_watch", "item_not_found"]) {
    const b = backend(happy({ "POST /api/watches/external/draft": [reason === "item_not_found" ? 422 : 409, { ok: false, reason }] }));
    const ui = fakeRender();
    const r = await StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake() });
    assert.equal(r.ok, false, reason);
    assert.equal(r.code, reason);
    assert.equal(typeof r.reason, "string");
    assert.ok(r.reason.length > 10);
    assert.equal(ui.spec, null);
    assert.equal(b.calls.some((c) => c.url === "/api/watches/external"), false);
  }
});

test("the window names the caller, shows the draft and sends who asked from the runtime only", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const p = StartWatch.start({ ...ARGS }, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake() });
  await shown(ui);
  assert.equal(ui.spec.heading, "Watch with W3GENT");
  assert.equal(ui.spec.intro, "The assistant on mendwell-agentic.vercel.app asked W3GENT to watch this for you. W3GENT's server checks VoltParts's public feed every 5 minutes, even when every tab is closed, and alerts you once when it becomes true. Nothing is reserved.");
  assert.equal(ui.spec.title, "VoltParts: BAT-PXL7A-01 stock > 0");
  assert.match(ui.spec.current, /stock is 0/);
  assert.equal(ui.spec.alerts, "offer");
  const sent = b.calls.find((c) => c.url === "/api/watches/external/draft").body;
  assert.equal(sent.requestedBy, MENDWELL);
  assert.equal(sent.item, "BAT-PXL7A-01");
  ui.handlers.onCancel();
  await p;
});

test("confirm subscribes to push inside the click, then starts the watch, and answers with the id and alertsInThisBrowser", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const push = pushFake("off");
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push, holdMs: 1, origin: "https://w3gent.vercel.app" });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: true });
  assert.deepEqual(push.calls, ["subscribe"]);
  const order = b.calls.map((c) => c.url);
  assert.ok(order.indexOf("/api/watches/external") > -1);
  assert.equal(ui.done.title, "Watch started");
  assert.equal(ui.done.manage, "https://w3gent.vercel.app/app/waits/wat_0123456789ab");
  const r = await p;
  assert.deepEqual(r, { ok: true, watchId: "wat_0123456789ab", summary: "W3GENT is watching VoltParts: BAT-PXL7A-01 stock > 0, every 5 minutes. Nothing is reserved; the visitor gets one alert when it becomes true.", alertsInThisBrowser: true, manage: "https://w3gent.vercel.app/app/waits/wat_0123456789ab" });
});

test("denied or unsupported push still starts the watch, with alertsInThisBrowser false", async () => {
  for (const [state, sub, alertMe] of [["denied", null, false], ["unsupported", null, false], ["off", { ok: false, reason: "denied" }, true]]) {
    const b = backend(happy());
    const ui = fakeRender();
    const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake(state, sub), holdMs: 1 });
    await shown(ui);
    if (state !== "off") assert.equal(ui.spec.alerts, "page");
    await ui.handlers.onConfirm({ alertMe });
    const r = await p;
    assert.equal(r.ok, true, state);
    assert.equal(r.alertsInThisBrowser, false, state);
  }
});

test("push already on is said, and needs no subscribe", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const push = pushFake("on");
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push, holdMs: 1 });
  await shown(ui);
  assert.equal(ui.spec.alerts, "on");
  await ui.handlers.onConfirm({ alertMe: true });
  assert.deepEqual(push.calls, []);
  assert.equal((await p).alertsInThisBrowser, true);
});

test("cancel answers the cancel sentence and starts nothing", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake() });
  await shown(ui);
  ui.handlers.onCancel();
  assert.deepEqual(await p, { ok: false, reason: CANCELLED });
  assert.equal(CANCELLED, "The visitor cancelled in W3GENT's window. No watch was started.");
  assert.equal(b.calls.some((c) => c.url === "/api/watches/external"), false);
});

test("a lost answer is unknown and the window can't submit again", async () => {
  const b = backend(happy({ "POST /api/watches/external": "throw" }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  assert.deepEqual(await p, { ok: false, outcome: "unknown", reason: UNKNOWN });
  assert.equal(UNKNOWN, "We couldn't confirm whether the watch started. Don't retry; open W3GENT's Watches page to check.");
  assert.equal(ui.errors.at(-1).m, UNKNOWN);
  assert.equal(ui.errors.at(-1).final, true);
  await ui.handlers.onConfirm({ alertMe: false });
  assert.equal(b.calls.filter((c) => c.url === "/api/watches/external").length, 1, "no second submit");
});

test("a refusal on start keeps the form open with the reason", async () => {
  const b = backend(happy({ "POST /api/watches/external": [409, { ok: false, reason: "too_many_watches" }] }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on") });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  assert.equal(ui.errors.length, 1);
  assert.equal(ui.errors[0].final, undefined);
  ui.handlers.onCancel();
  assert.equal((await p).ok, false);
});

test("starting a watch you already have says so and answers with the existing id", async () => {
  const b = backend(happy({ "POST /api/watches/external": [200, { ok: true, existing: true, watch: WATCH }] }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  assert.equal(ui.done.title, "You already watch this.");
  const r = await p;
  assert.equal(r.ok, true);
  assert.equal(r.watchId, WATCH.id);
});

test("the caller gets no feed URL, workspace id or push detail", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("off"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: true });
  const text = JSON.stringify(await p);
  for (const leak of ["availability.json", "ws_1", "psb_1", "feedUrl"]) assert.equal(text.includes(leak), false, leak);
});

test("closing the done view answers at once", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 60000 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  ui.close();
  assert.equal((await p).ok, true);
});

test("too many new workspaces from this network is said plainly", async () => {
  const b = backend(happy({ "POST /api/workspace/ensure": [429, { ok: false, reason: "workspace_limit" }] }));
  const r = await StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: fakeRender().render, push: pushFake() });
  assert.equal(r.ok, false);
  assert.match(r.reason, /Too many new workspaces/);
});

// Plan 7 final review.
const reasonUi = () => {
  const r = { shown: [], closers: [] };
  r.showReason = (message) => new Promise((resolve) => { r.shown.push(message); r.closers.push(resolve); });
  return r;
};

test("a refusal before the form is shown in the window, and answered only once it's closed", async () => {
  const b = backend(happy({ "POST /api/watches/external/draft": [409, { ok: false, reason: "not_watchable" }] }));
  const ui = fakeRender();
  const reasons = reasonUi();
  let settled = false;
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake(), showReason: reasons.showReason }).then((r) => ((settled = true), r));
  for (let i = 0; i < 50 && !reasons.shown.length; i++) await new Promise((r) => setTimeout(r, 1));
  assert.deepEqual(reasons.shown, ["This site doesn't declare any feed that can be watched."]);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(settled, false, "the caller waits while the visitor reads it");
  reasons.closers[0]();
  assert.equal((await p).code, "not_watchable");
});

test("the cookie sentence is shown in the window too", async () => {
  const b = backend(happy({ "POST /api/workspace/ensure": [200, { ok: true, pending: true }] }));
  const reasons = reasonUi();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: fakeRender().render, push: pushFake(), showReason: reasons.showReason, host: "w3gent.vercel.app" });
  for (let i = 0; i < 50 && !reasons.shown.length; i++) await new Promise((r) => setTimeout(r, 1));
  assert.match(reasons.shown[0], /Allow cookies for w3gent\.vercel\.app/);
  reasons.closers[0]();
  assert.equal((await p).code, "workspace_unavailable");
});

test("a lost answer stays on screen until the visitor closes it", async () => {
  const b = backend(happy({ "POST /api/watches/external": "throw" }));
  const ui = fakeRender();
  let settled = false;
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 60000 }).then((r) => ((settled = true), r));
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(settled, false);
  assert.equal(typeof ui.errors.at(-1).onClose, "function");
  ui.errors.at(-1).onClose();
  assert.equal((await p).outcome, "unknown");
});

test("the summary uses the watch's own cadence, and a resumed watch says so", async () => {
  const b = backend(happy({ "POST /api/watches/external": [200, { ok: true, existing: true, resumed: true, watch: { ...WATCH, cadence: 900 } }] }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false });
  assert.equal(ui.done.title, "You already had this watch, paused. It's active again.");
  assert.match((await p).summary, /every 15 minutes/);
});

test("while starting, Cancel does nothing", async () => {
  let release;
  const b = backend(happy({ "POST /api/watches/external": () => new Promise((r) => (release = () => r([200, { ok: true, watch: WATCH }]))) }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  const confirming = ui.handlers.onConfirm({ alertMe: false });
  for (let i = 0; i < 50 && !release; i++) await new Promise((r) => setTimeout(r, 1));
  assert.equal(ui.handlers.busy(), true, "the view can ask whether a start is in flight");
  ui.handlers.onCancel();
  release();
  await confirming;
  assert.equal((await p).ok, true);
});

// Differentiator 3: "Also tell <host>".
const TELL = { ...DRAFT, tell: { host: "mendwell-agentic.vercel.app" } };
const REF = "cbr_" + "r".repeat(43);

test("the window offers to tell the caller only when the caller can be told", async () => {
  for (const [draft, expected] of [[TELL, "mendwell-agentic.vercel.app"], [DRAFT, null], [{ ...DRAFT, tell: null }, null]]) {
    const b = backend(happy({ "POST /api/watches/external/draft": [200, { ok: true, draft }] }));
    const ui = fakeRender();
    const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on") });
    await shown(ui);
    assert.equal(ui.spec.tell, expected);
    ui.handlers.onCancel();
    await p;
  }
});

test("ticked, the start asks for it and the caller gets the reference; unticked, neither", async () => {
  for (const tell of [true, false]) {
    const b = backend(happy({ "POST /api/watches/external/draft": [200, { ok: true, draft: TELL }], "POST /api/watches/external": [200, { ok: true, watch: WATCH, ...(tell ? { callbackRef: REF } : {}) }] }));
    const ui = fakeRender();
    const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
    await shown(ui);
    await ui.handlers.onConfirm({ alertMe: false, tell });
    const sent = b.calls.find((c) => c.url === "/api/watches/external").body;
    assert.equal(sent.tell, tell ? true : undefined);
    assert.equal((await p).callbackRef, tell ? REF : undefined);
  }
});

test("a tick is never sent when the window didn't offer it", async () => {
  const b = backend(happy());
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false, tell: true });
  assert.equal(b.calls.find((c) => c.url === "/api/watches/external").body.tell, undefined);
  await p;
});

test("a tick that couldn't be set is said in the window", async () => {
  const b = backend(happy({ "POST /api/watches/external/draft": [200, { ok: true, draft: TELL }] }));
  const ui = fakeRender();
  const p = StartWatch.start(ARGS, ctx, { fetchImpl: b.fetchImpl, render: ui.render, push: pushFake("on"), holdMs: 1 });
  await shown(ui);
  await ui.handlers.onConfirm({ alertMe: false, tell: true });
  assert.equal(ui.done.notTold, "mendwell-agentic.vercel.app");
  await p;
});

// 21 Dec 2026: the chat waits at most 5 s after "Watch started" (was 15 s); the window says it closes itself.
test("the result goes back to the chat 5 seconds after the watch starts", async () => {
  const { HOLD_MS } = await import("../src/lib/agentic/start-watch.js");
  assert.equal(HOLD_MS, 5000);
});

test("the done window says it closes by itself and the chat carries on", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync(new URL("../public/bridge/start-watch-window.js", import.meta.url), "utf8");
  assert.match(src, /This window closes by itself in a few seconds, and your chat carries on\./);
});

test("a watch asked for by a live widget names the page the widget is on", async () => {
  const { startSpec } = await import("../src/lib/agentic/start-watch.js");
  const spec = startSpec(DRAFT, "w3gent.vercel.app", "page", "blog.example");
  assert.match(spec.intro, /^A live widget on blog\.example asked W3GENT to watch this for you\. /);
  assert.match(startSpec(DRAFT, "w3gent.vercel.app", "page", null).intro, /^The assistant on w3gent\.vercel\.app/);
});
