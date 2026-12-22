// Open slots carry the date already written out. The free AI was given date "2026-12-25" and wrote
// "Friday, 26 December 2025" (traced live, 22 Dec 2026): it worked the weekday out itself.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { registerActions as bridge } from "../mendwell/public/bridge/bridge-actions.js";

const original = { fetch: globalThis.fetch, document: globalThis.document };
afterEach(() => Object.assign(globalThis, original));

async function openSlots(register, answer) {
  globalThis.fetch = async () => new Response(JSON.stringify(answer), { headers: { "content-type": "application/json" } });
  globalThis.document = { body: { dataset: { type: "repair" } } };
  const defs = [];
  await register({ register: (d) => defs.push(d) });
  return defs.find((d) => d.name === "get_open_slots");
}
const page = async () => (await import("../mendwell/public/site-actions.js")).registerActions;
const slots = (date) => ({ ok: true, date, slots: [{ time: "09:30", available: true }], timezone: "Asia/Kolkata" });

for (const [where, load] of [["the bridge", async () => bridge], ["the page's own agents", page]]) {
  test(`${where}: open slots say the day in words, and the tool says to copy it`, async () => {
    const register = await load();
    for (const [date, day] of [["2026-12-25", "Friday, 25 December 2026"], ["2027-01-01", "Friday, 1 January 2027"]]) {
      const action = await openSlots(register, slots(date));
      const out = await action.execute({ serviceId: "screen", date });
      assert.equal(out.day, day);
      assert.equal(out.date, date);
      assert.deepEqual(out.slots, slots(date).slots);
      assert.match(action.description, /exactly as "day" gives it/);
    }
  });
  test(`${where}: a refusal is passed on unchanged`, async () => {
    const refusal = { ok: false, reason: "Select a date between tomorrow and ten days ahead.", validDates: ["2026-12-23"] };
    const action = await openSlots(await load(), refusal);
    assert.deepEqual(await action.execute({ serviceId: "screen", date: "2025-12-26" }), refusal);
  });
}
