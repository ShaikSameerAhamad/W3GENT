import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker from "../src/index.js";
import { env, callWorker, S1 } from "./helpers.mjs";
import { restoreFetch, call, siteWithCapabilities, VOLT_DECL, DECL_URL } from "./reuse-helpers.mjs";

afterEach(restoreFetch);
const MW = "https://mendwell-agentic.vercel.app";
const MW_DECL = JSON.parse(readFileSync(new URL("../../community/examples/mendwell.w3gent.json", import.meta.url), "utf8"));
const obj = (properties = {}, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const MW_CATALOG = [
  { name: "get_open_slots", description: "Slots.", effect: "read", availability: "bridge", inputSchema: obj({ serviceId: { type: "string", enum: ["battery", "screen"] }, date: { type: "string", description: "YYYY-MM-DD" } }, ["serviceId", "date"]) },
  { name: "book_appointment", description: "Book.", effect: "irreversible", availability: "bridge", inputSchema: obj({ serviceId: { type: "string" }, device: { type: "string" }, date: { type: "string" }, time: { type: "string" } }, ["serviceId", "device", "date", "time"]) },
];
const PART = { sku: "BAT-PXL7A-01", quantity: 1 };

// Both shops' files; state.volt / state.mend replace one (null = 404).
function serveBoth(state = {}) {
  globalThis.fetch = async (url) => {
    const u = String(url);
    const pick = u === DECL_URL ? ("volt" in state ? state.volt : VOLT_DECL) : u === MW + "/.well-known/w3gent.json" ? ("mend" in state ? state.mend : MW_DECL) : undefined;
    if (pick === undefined || pick === null) return new Response("no", { status: 404 });
    return new Response(JSON.stringify(pick), { status: 200 });
  };
}

async function twoSites(e) {
  const volt = await siteWithCapabilities(e);
  const snapshot = { name: "repair_service", frontMan: "repair_assistant", agents: [], edges: [] };
  const site = (await call(e, "POST", "/sites", { body: { networkUrl: MW + "/repair_service", source: "url", manifestHash: "c".repeat(64), networkHash: "d".repeat(64), snapshot } })).json.site;
  const r = await call(e, "POST", `/sites/${site.id}/capabilities`, { body: { bridgeUrl: MW + "/bridge/action-bridge.html", providerName: "Mendwell Agent", catalog: MW_CATALOG } });
  const mend = { site, caps: Object.fromEntries(r.json.capabilities.map((c) => [c.actionName, c])) };
  return { volt, mend };
}
const make = (e, body) => call(e, "POST", "/widgets", { body });

test("options list the reads a site lets others reuse, with booking and alerts from its file", async () => {
  serveBoth();
  const e = env();
  const { volt } = await twoSites(e);
  const r = await call(e, "GET", `/widgets/options?siteId=${volt.site.id}`);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.options.length, 1);
  const o = r.json.options[0];
  assert.equal(o.capabilityId, volt.caps.get_part_availability.id);
  assert.equal(o.name, "Live part availability");
  assert.equal(o.description, "Live price and stock for one VoltParts part.");
  assert.equal(o.provider.name, "VoltParts");
  assert.equal(o.book.actionName, "reserve_part");
  assert.deepEqual(o.book.origins, ["https://w3gent-embed-test.vercel.app", "https://w3gent.vercel.app"]);
  assert.equal(o.alert.itemKey, "sku");
  assert.deepEqual(o.alert.fields.map((f) => f.name), ["stock", "price", "revision"]);
});

test("a site's options are only its own and only for this workspace", async () => {
  serveBoth();
  const e = env();
  await twoSites(e);
  assert.equal((await call(e, "GET", "/widgets/options?siteId=site_000000000000")).status, 404);
});

test("a widget makes its shares; booking is shared for the site's allowed hosts", async () => {
  serveBoth();
  const e = env();
  const { volt, mend } = await twoSites(e);
  const r = await make(e, { title: "Fix my Pixel battery", origins: "*", parts: [
    { capabilityId: volt.caps.get_part_availability.id, args: PART, book: false, alert: { field: "stock", op: "gt", value: 0 } },
    { capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: null },
  ] });
  assert.equal(r.status, 200, r.text);
  const w = r.json.widget;
  assert.match(w.id, /^wdg_[0-9a-f]{12}$/);
  assert.match(w.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(w.title, "Fix my Pixel battery");
  assert.equal(w.status, "active");
  assert.equal(w.parts.length, 2);
  assert.equal(w.parts[0].provider.name, "VoltParts");
  assert.equal(w.parts[0].writeShareId, null);
  assert.deepEqual(w.parts[0].alert, { field: "stock", op: "gt", value: 0 });
  assert.equal(w.parts[1].provider.name, "Mendwell");
  assert.match(w.parts[1].writeShareId, /^shr_/);
  const shares = (await call(e, "GET", "/shares")).json.shares;
  assert.equal(shares.length, 3);
  const write = shares.find((s) => s.id === w.parts[1].writeShareId);
  assert.equal(write.actionName, "book_appointment");
  assert.deepEqual(write.embedOrigins, ["https://w3gent-embed-test.vercel.app", "https://w3gent.vercel.app"]);
  assert.deepEqual(shares.find((s) => s.id === w.parts[1].readShareId).args, { serviceId: "battery", date: "tomorrow" });
  assert.equal((await call(e, "GET", "/widgets")).json.widgets.length, 1);
  assert.ok((await call(e, "GET", "/activity")).json.items.some((a) => a.kind === "widget.published"));
});

test("booking on other hosts still works on the link; a site that allows none of them is refused", async () => {
  serveBoth();
  const e = env();
  const { mend } = await twoSites(e);
  const slots = { capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: null };
  const r = await make(e, { origins: ["https://blog.example"], parts: [slots] });
  assert.equal(r.status, 200, r.text);
  const write = (await call(e, "GET", "/shares")).json.shares.find((s) => s.id === r.json.widget.parts[0].writeShareId);
  assert.deepEqual(write.embedOrigins, ["https://w3gent.vercel.app"]);
  serveBoth({ mend: { ...MW_DECL, capabilities: MW_DECL.capabilities.map((c) => (c.effect === "read" ? c : { ...c, embed_origins: ["https://other.example"] })) } });
  const refused = await make(e, { origins: ["https://blog.example"], parts: [slots] });
  assert.equal(refused.status, 422);
  assert.equal(refused.json.reason, "book_not_allowed");
});

test("booking needs a reusable follow-up write", async () => {
  serveBoth({ mend: { ...MW_DECL, capabilities: MW_DECL.capabilities.filter((c) => c.effect === "read") } });
  const e = env();
  const { mend } = await twoSites(e);
  const r = await make(e, { origins: "*", parts: [{ capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: null }] });
  assert.equal(r.status, 422);
  assert.equal(r.json.reason, "book_not_allowed");
  const o = (await call(e, "GET", `/widgets/options?siteId=${mend.site.id}`)).json.options[0];
  assert.equal(o.book, null);
});

test("an alert needs a declared feed, a safe field and the item in the inputs", async () => {
  serveBoth();
  const e = env();
  const { volt, mend } = await twoSites(e);
  const bad = [
    { capabilityId: volt.caps.get_part_availability.id, args: PART, book: false, alert: { field: "secret", op: "gt", value: 0 } },
    { capabilityId: volt.caps.get_part_availability.id, args: PART, book: false, alert: { field: "stock", op: "like", value: 0 } },
    { capabilityId: volt.caps.get_part_availability.id, args: { quantity: 1 }, book: false, alert: { field: "stock", op: "gt", value: 0 } },
    { capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: false, alert: { field: "days_to_next_slot", op: "lte", value: "1" } },
  ];
  for (const part of bad) {
    const r = await make(e, { origins: "*", parts: [part] });
    assert.equal(r.status, 422, JSON.stringify(part));
    assert.equal(r.json.reason, "alert_not_allowed");
  }
  const ok = await make(e, { origins: "*", parts: [{ capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: false, alert: { field: "days_to_next_slot", op: "lte", value: 1 } }] });
  assert.equal(ok.status, 200, ok.text);
});

test("two parts must be two different sites", async () => {
  serveBoth();
  const e = env();
  const { volt } = await twoSites(e);
  const p = { capabilityId: volt.caps.get_part_availability.id, args: PART, book: false, alert: null };
  const r = await make(e, { origins: "*", parts: [p, p] });
  assert.equal(r.status, 422);
  assert.equal(r.json.reason, "same_provider");
});

test("nothing is made when one part fails", async () => {
  serveBoth();
  const e = env();
  const { volt, mend } = await twoSites(e);
  const r = await make(e, { origins: "*", parts: [
    { capabilityId: volt.caps.get_part_availability.id, args: PART, book: true, alert: null },
    { capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: { field: "nope", op: "gt", value: 0 } },
  ] });
  assert.equal(r.status, 422);
  assert.equal((await call(e, "GET", "/shares")).json.shares.length, 0);
  assert.equal((await call(e, "GET", "/widgets")).json.widgets.length, 0);
});

test("bad bodies are refused", async () => {
  serveBoth();
  const e = env();
  const { volt } = await twoSites(e);
  const p = { capabilityId: volt.caps.get_part_availability.id, args: PART, book: false, alert: null };
  for (const body of [{ origins: "*", parts: [] }, { origins: "*", parts: [p, p, p] }, { origins: "*", parts: [p], title: "x".repeat(81) }, { origins: "*", parts: [{ ...p, extra: 1 }] }, { parts: [p] }, { origins: "*", parts: [{ ...p, args: { password: "x" } }] }]) {
    const r = await make(e, body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
});

test("a write capability can't be a widget's read", async () => {
  serveBoth();
  const e = env();
  const { volt } = await twoSites(e);
  const r = await make(e, { origins: "*", parts: [{ capabilityId: volt.caps.reserve_part.id, args: PART, book: false, alert: null }] });
  assert.equal(r.status, 422);
  assert.equal(r.json.reason, "not_a_read");
});

test("revoking a widget revokes its shares; pausing pauses the widget only", async () => {
  serveBoth();
  const e = env();
  const { mend } = await twoSites(e);
  const w = (await make(e, { origins: "*", parts: [{ capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: true, alert: null }] })).json.widget;
  const paused = await call(e, "POST", `/widgets/${w.id}/pause`);
  assert.equal(paused.json.widget.status, "paused");
  assert.ok((await call(e, "GET", "/shares")).json.shares.every((s) => s.status === "active"));
  assert.equal((await call(e, "POST", `/widgets/${w.id}/resume`)).json.widget.status, "active");
  assert.equal((await call(e, "POST", `/widgets/${w.id}/revoke`)).json.widget.status, "revoked");
  assert.ok((await call(e, "GET", "/shares")).json.shares.every((s) => s.status === "revoked"));
  assert.equal((await call(e, "POST", `/widgets/${w.id}/resume`)).status, 409);
});

test("another workspace can't control a widget", async () => {
  serveBoth();
  const e = env();
  const { mend } = await twoSites(e);
  const w = (await make(e, { origins: "*", parts: [{ capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: false, alert: null }] })).json.widget;
  const other = "B".repeat(42) + "_";
  await callWorker(worker, e, "POST", "/workspace/ensure", { secret: other });
  assert.equal((await call(e, "POST", `/widgets/${w.id}/revoke`, { secret: other })).status, 404);
});

test("forgetting the workspace deletes its widgets", async () => {
  serveBoth();
  const e = env();
  const { mend } = await twoSites(e);
  await make(e, { origins: "*", parts: [{ capabilityId: mend.caps.get_open_slots.id, args: { serviceId: "battery", date: "tomorrow" }, book: false, alert: null }] });
  const before = await e.DB.prepare("SELECT COUNT(*) AS n FROM widgets").first();
  assert.equal(Number(before.n), 1);
  const f = await call(e, "POST", "/workspace/forget");
  assert.equal(f.status, 200, f.text);
  assert.equal(Number((await e.DB.prepare("SELECT COUNT(*) AS n FROM widgets").first()).n), 0);
});
