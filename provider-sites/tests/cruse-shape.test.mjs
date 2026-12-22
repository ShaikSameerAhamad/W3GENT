// The free model often writes a widget as { type, label, options: [{ label, value }] }. The official
// runtime wants { kind, title }, so it rejected these and the visitor saw "could not complete".
// Both shops repair the shape with the same module W3GENT uses (community/runtime-fixes/shape.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const ROOT = new URL("../", import.meta.url);
// Sent by the free model on Mendwell, 21 Dec 2026 (the live chat showed "Render Cruse could not complete").
const SENT = { version: 1, components: [{ type: "choice", name: "selectAppointmentSlot", label: "Choose an available slot for your Zorvane 7A battery replacement (22 December 2026)", options: [{ label: "09:30 AM", value: "09:30" }, { label: "11:00 AM", value: "11:00" }, { label: "02:00 PM", value: "14:00" }, { label: "04:30 PM", value: "16:30" }] }] };

test("the shops' shape module is W3GENT's, unchanged", () => {
  assert.equal(readFileSync(new URL("shared/fix-shape.js", ROOT), "utf8"), readFileSync(new URL("../community/runtime-fixes/shape.js", ROOT), "utf8"));
});

for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: a choice written with type and label becomes buttons`, async () => {
    const cruse = await import(pathToFileURL(new URL(`.build/${site}/public/runtime/cruse.js`, ROOT).pathname.replace(/^\/([A-Za-z]:)/, "$1")).href);
    const { presentation, issues } = cruse.normalizePresentation(SENT, "t1");
    assert.deepEqual(issues, []);
    const [choice] = presentation.components;
    assert.equal(choice.kind, "choice");
    assert.equal(choice.title, SENT.components[0].label);
    assert.deepEqual(choice.options.map((o) => [o.title, o.value]), [["09:30 AM", "09:30"], ["11:00 AM", "11:00"], ["02:00 PM", "14:00"], ["04:30 PM", "16:30"]]);
  });

  test(`${site}: a widget already in the runtime's shape is unchanged`, async () => {
    const cruse = await import(pathToFileURL(new URL(`.build/${site}/public/runtime/cruse.js`, ROOT).pathname.replace(/^\/([A-Za-z]:)/, "$1")).href);
    const right = { kind: "choice", title: "Pick a time", options: [{ title: "09:30", value: "09:30" }] };
    assert.deepEqual(cruse.normalizePresentation({ version: 1, components: [right] }, "t2").presentation.components, [{ ...right, id: "t2-1" }]);
  });

  test(`${site}: something that is no widget is still refused`, async () => {
    const cruse = await import(pathToFileURL(new URL(`.build/${site}/public/runtime/cruse.js`, ROOT).pathname.replace(/^\/([A-Za-z]:)/, "$1")).href);
    const { presentation, issues } = cruse.normalizePresentation({ version: 1, components: [{ type: "banner", text: "hi" }] }, "t3");
    assert.equal(presentation, null);
    assert.equal(issues.length, 1);
  });
}

// Sent by the free model on Mendwell, 21 Dec 2026 ("Invalid choice component"): choices under "items" as { id, text }.
const ITEMS = { version: 1, components: [{ type: "choice", name: "selectSlot", label: "Choose a time for your Zorvane 7A battery replacement", items: [{ id: "2026-12-22T09:30:00", text: "Tuesday 22 Dec, 09:30 AM" }, { id: "2026-12-22T11:00:00", text: "Tuesday 22 Dec, 11:00 AM" }] }] };
for (const site of ["voltparts", "mendwell"]) {
  test(`${site}: choices written as items with id and text become buttons`, async () => {
    const cruse = await import(pathToFileURL(new URL(`.build/${site}/public/runtime/cruse.js`, ROOT).pathname.replace(/^\/([A-Za-z]:)/, "$1")).href);
    const { presentation, issues } = cruse.normalizePresentation(ITEMS, "t1");
    assert.deepEqual(issues, []);
    assert.deepEqual(presentation.components[0].options.map((o) => [o.title, o.value]), [["Tuesday 22 Dec, 09:30 AM", "2026-12-22T09:30:00"], ["Tuesday 22 Dec, 11:00 AM", "2026-12-22T11:00:00"]]);
  });
}
