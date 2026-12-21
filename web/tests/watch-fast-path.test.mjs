// A partner site's complete watch request is started by W3GENT's front agent in one step (21 Dec 2026).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const hocon = JSON.parse(fs.readFileSync(new URL("../public/w3gent.hocon", import.meta.url), "utf8"));
const tool = (name) => hocon.tools.find((t) => t.name === name);

test("the front agent starts a partner's complete watch request itself", () => {
  const front = tool("front_coordinator");
  assert.ok(front.tools.includes("website_start_watch"));
  assert.match(front.instructions, /leave actionName out\) and report its summary/);
  assert.match(front.instructions, /^You are W3GENT's front agent\. First check: when another site asks to watch something and gives the provider's address, the item's key \(such as a SKU\), the field and the condition, call website_start_watch yourself with them .*. Such a request never goes to a specialist, and no shop is asked/);
});

test("the watch specialist skips the lookup when the request already has every detail", () => {
  assert.match(tool("watch_specialist").instructions, /When another site calls with the provider, item key, field and condition, call website_start_watch directly and leave actionName out; use website_list_public_watchable only when one is missing\./);
});

test("start_watch says it can be called directly when the details are known", async () => {
  const src = fs.readFileSync(new URL("../public/bridge/bridge-actions.js", import.meta.url), "utf8");
  assert.match(src, /If you already have the provider, the item's key and a numeric field, call this directly; otherwise call list_public_watchable first/);
});

// 21 Dec 2026: a bare watch address ran off the chat bubble and wasn't clickable.
test("W3GENT's front agent writes web addresses as short clickable links", () => {
  assert.match(tool("front_coordinator").instructions, /Write a web address as a short link with words, such as \[Manage this watch on W3GENT\]\(address\), never as a bare address\./);
});

test("long text wraps inside W3GENT's chat bubbles", () => {
  const css = fs.readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.ns-msg \{ overflow-wrap: anywhere; \}/);
});
