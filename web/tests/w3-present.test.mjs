// Whether a reply needs something to tap. The safety net is narrow: a wrong button is worse than none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { present, tidy } from "../agent/w3-present.js";

const choices = (p) => p?.components.find((c) => c.kind === "choice")?.options.map((o) => o.title) ?? null;

test("free times the reply asks about become choices", () => {
  const text = "Mendwell has room on 2026-12-09. The free slots are 09:30, 11:00, 14:00 and 16:30 IST. Which time suits you?";
  assert.deepEqual(choices(present(null, text)), ["09:30", "11:00", "14:00", "16:30"]);
  assert.deepEqual(choices(present(null, "16:00 is not free. Open times are 14:00 and 16:30. Which time would you like?")), ["14:00", "16:30"]);
});

test("nothing is guessed when the times are unclear", () => {
  for (const text of [
    "14:00 has gone. Which time would you like?",
    "09:30 and 11:00 are free but 14:00 is taken. Which time would you like?",
    "We are open from 09:30 to 18:00. What time suits you?",
    "Your booking is at 16:30. Another is at 11:00. Which time should I change?",
    "Free on 2026-12-09 at 09:30 and 11:00, and free on 2026-12-10 at 14:00. Which time?",
    "Free times are 02:00 PM and 04:30 PM. Which time?",
    "VoltParts has 4 batteries.",
    "Shall I reserve it for you?",
    "Here is a summary:\n* Item: battery\n* Price: ₹1,250\nWould you pick another?",
  ])
    assert.equal(present(null, text), null, text);
});

test("only a pure yes-or-no card is dropped", () => {
  const card = (titles) => ({ version: 1, components: [{ kind: "choice", id: "c", title: "t", options: titles.map((title) => ({ title, value: title })) }] });
  assert.equal(present(card(["Yes, continue", "Not now"]), "Would you like me to check?"), null);
  for (const titles of [["Cancel MW-1", "Cancel VP-2"], ["Continue with VoltParts", "Continue with Mendwell"], ["OK battery", "No-name battery"]]) assert.deepEqual(present(card(titles), "Which?"), card(titles));
  const form = { version: 1, components: [{ kind: "form", id: "f", schema: { type: "object", properties: { date: { type: "string" } } } }] };
  assert.deepEqual(present(form, "Which date?"), form);
});

test("the reply does not repeat what the buttons show, or print item codes", () => {
  const card = { version: 1, components: [{ kind: "choice", id: "w3-offer", options: [{ title: "09:30" }, { title: "14:00" }] }] };
  const text = "Mendwell has these times:\n\n**09:30** — available\n- 14:00 (free)\n\nLabor is ₹549. The 16:30 slot is taken.";
  assert.equal(tidy(text, card), "Mendwell has these times:\n\nLabor is ₹549. The 16:30 slot is taken.");
  assert.equal(tidy("Zorvane 7A battery (SKU: BAT-PXL7A-01) is ₹1,250.\n\n**SKU:** BAT-OP11-01\n| SKU | BAT-OP11-01 |\nStock: 9", null), "Zorvane 7A battery is ₹1,250.\n\nStock: 9");
  assert.equal(tidy("Your booking is at 09:30.", null), "Your booking is at 09:30.");
});
