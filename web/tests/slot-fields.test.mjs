import { test } from "node:test";
import assert from "node:assert/strict";
import { isDateField, isTimeField, dayIn, freeTimes, plainHint } from "../src/lib/app/slot-fields.js";

const date = { name: "date", kind: "text", description: "Date YYYY-MM-DD from get_open_slots." };
const time = { name: "time", kind: "enum", options: ["09:30", "11:00"], description: "A free time from get_open_slots, IST." };

test("a date and a time are recognised from what the site declares", () => {
  assert.equal(isDateField(date), true);
  assert.equal(isDateField({ name: "device", kind: "text", description: "Exact device model." }), false);
  assert.equal(isTimeField(time), true);
  assert.equal(isTimeField({ name: "size", kind: "enum", options: ["S", "M"], description: "" }), false);
  assert.equal(isTimeField({ name: "none", kind: "enum", options: [], description: "" }), false);
});

test("the day is counted in the shop's time zone, across a month's end", () => {
  const now = new Date("2026-12-31T20:00:00Z"); // already 1 January in India
  assert.equal(dayIn(1, "Asia/Kolkata", now), "2027-01-02");
  assert.equal(dayIn(1, "UTC", now), "2027-01-01");
  assert.match(dayIn(0, "Not/AZone", now), /^\d{4}-\d\d-\d\d$/);
});

test("only free times the action accepts are offered; an unreadable answer is null", () => {
  const value = { slots: [{ time: "09:30", available: false }, { time: "11:00", available: true }, { time: "12:00", available: true }] };
  assert.deepEqual(freeTimes(value, time.options), ["11:00"]);
  assert.deepEqual(freeTimes({ slots: [] }, time.options), []);
  assert.equal(freeTimes({ ok: false }, time.options), null);
  assert.equal(freeTimes(null, time.options), null);
});

test("a hint written for an agent is not shown to a person", () => {
  assert.equal(plainHint("Date YYYY-MM-DD from get_open_slots."), "");
  assert.equal(plainHint("A free time from get_open_slots, IST."), "");
  assert.equal(plainHint("Exact device model, such as Zorvane 7A."), "Exact device model, such as Zorvane 7A.");
});
