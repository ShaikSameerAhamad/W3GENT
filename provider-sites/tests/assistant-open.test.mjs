// The "Ask" buttons and the assistant launcher open the chat itself, whichever tab was shown
// last. Official check, 22 Dec 2026: after it opened Settings, "Ask our agent" reopened the
// panel on Settings, the message box stayed hidden (0x0) and P1 fell back to a visitor key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../shared/public/app.js", import.meta.url), "utf8");

test("every way into the assistant except Settings shows the Chat tab", () => {
  assert.match(app, /openChat=\(\)=>\{open\(\);tab\('chat'\)\}/);
  assert.match(app, /launch\.onclick=openChat/);
  assert.match(app, /for\(let id of \['#ask','#ask2'\]\)\$\(id\)\.onclick=openChat/);
  // Settings still opens on Settings.
  assert.match(app, /\$\('#settings-shortcut'\)\.onclick=\(\)=>\{open\(\);tab\('settings'\)\}/);
});
