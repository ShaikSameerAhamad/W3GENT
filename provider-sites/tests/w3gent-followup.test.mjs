// Differentiator 3: Mendwell's page keeps W3GENT's reference and offers the booking.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFollowup, fillChat } from "../mendwell/public/w3gent-followup.js";

const W3 = "https://w3gent.vercel.app";
const REF = "cbr_" + "r".repeat(43);
const EVENT = { id: "wev_0123456789ab", provider: "https://voltparts-agentic.vercel.app", item: "BAT-PXL7A-01", field: "stock", observed: 3 };

function setup(events = [EVENT]) {
  const data = new Map();
  const asked = [];
  const shown = [];
  const f = createFollowup({
    storage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
    fetchImpl: async (url) => (asked.push(url), new Response(JSON.stringify({ ok: true, events }))),
    show: (offer) => shown.push(offer),
  });
  const result = (over = {}) => f.onResult({ bridge: W3 + "/bridge/action-bridge.html", name: "start_watch", result: { ok: true, callbackRef: REF }, ...over });
  return { f, asked, shown, result };
}

test("only W3GENT's start_watch reference is kept, and without one nothing is asked", async () => {
  const s = setup();
  s.result({ bridge: "https://evil.example/bridge/action-bridge.html" });
  s.result({ name: "reserve_part" });
  s.result({ result: { ok: true } });
  s.result({ result: { ok: true, callbackRef: "javascript:alert(1)" } });
  s.result({ bridge: "not a url" });
  await s.f.check();
  assert.deepEqual(s.asked, []);
  s.result();
  await s.f.check();
  assert.deepEqual(s.asked, ["/api/w3gent/events?ref=" + REF]);
});

test("an event is offered with the item and provider, and stays dismissed", async () => {
  const s = setup();
  s.result();
  await s.f.check();
  assert.equal(s.shown[0].title, "Your part is in, book the repair?");
  assert.equal(s.shown[0].detail, "BAT-PXL7A-01 at voltparts-agentic.vercel.app: stock is now 3.");
  assert.match(s.shown[0].request, /book a repair/i);
  s.shown[0].dismiss();
  await s.f.check();
  assert.equal(s.shown.length, 1);
});

test("at most five references are kept, and a failing server shows nothing", async () => {
  const s = setup([]);
  for (let i = 0; i < 8; i++) s.result({ result: { ok: true, callbackRef: "cbr_" + String(i).repeat(43) } });
  await s.f.check();
  assert.equal(s.asked.length, 5);
  assert.equal(s.shown.length, 0);
  const down = createFollowup({ storage: { getItem: () => JSON.stringify([REF]), setItem() {} }, fetchImpl: async () => { throw new Error("down"); }, show: () => assert.fail("nothing to show") });
  await down.check();
});

test("the built runtime announces partner results, and the page loads the follow-up", () => {
  const runtime = readFileSync(new URL("../.build/mendwell/public/runtime/action-transport.js", import.meta.url), "utf8");
  assert.match(runtime, /w3-partner-result[\s\S]{0,200}return result;/);
  const html = readFileSync(new URL("../mendwell/public/index.html", import.meta.url), "utf8");
  assert.ok(html.includes('<script type="module" src="/w3gent-followup.js"></script>'));
  assert.ok(html.includes('href="/w3gent-followup.css"'));
});

test("Book a repair writes into the assistant's composer, on the chat tab", () => {
  const clicked = [];
  const input = { value: "", dispatched: 0, dispatchEvent() { this.dispatched++; }, focus() { this.focused = true; } };
  const stale = { value: "" };
  const doc = {
    getElementById: (id) => (id === "ns-input" ? input : id === "ask" ? { click: () => clicked.push("ask") } : null),
    querySelector: (q) => (q === '[data-tab="chat"]' ? { click: () => clicked.push("chat") } : stale),
  };
  fillChat(doc, "book it");
  assert.deepEqual(clicked, ["ask", "chat"]);
  assert.equal(input.value, "book it");
  assert.equal(input.focused, true);
  assert.equal(stale.value, "");
  assert.match(readFileSync(new URL("../.build/mendwell/public/runtime/ui.js", import.meta.url), "utf8"), /id="ns-input"/);
});

test("every offer that can come back stays dismissed", async () => {
  const all = Array.from({ length: 25 }, (_, i) => ({ ...EVENT, id: "wev_" + String(i).padStart(12, "0") }));
  const s = setup(all);
  s.result();
  for (let i = 0; i < 25; i++) {
    await s.f.check();
    s.shown.at(-1).dismiss();
  }
  await s.f.check();
  assert.equal(s.shown.length, 25);
});
