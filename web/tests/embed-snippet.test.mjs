import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Vercel builds web/ on its own, so the snippet W3GENT serves is committed in web/public; it must
// stay byte-identical to the community source host pages are told about.
test("the served /embed.js equals the community snippet", () => {
  const norm = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(norm("../public/embed.js"), norm("../../community/embed/w3gent-embed.js"));
});
