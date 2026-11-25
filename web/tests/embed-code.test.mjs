import { test } from "node:test";
import assert from "node:assert/strict";
import { embedCode } from "../src/lib/agentic/embed-code.js";

const TOKEN = "T".repeat(43);

test("final review: embed code escapes the provider name in every attribute", () => {
  const evil = 'x"><img src=x onerror=alert(1)>&';
  const c = embedCode({ token: TOKEN, providerName: evil }, "https://w3gent.vercel.app");
  assert.equal(c.link, "https://w3gent.vercel.app/embed/" + TOKEN);
  for (const code of [c.iframe, c.snippet]) {
    assert.ok(!code.includes("<img"), code);
    assert.ok(!code.includes('x">'), code);
    assert.ok(code.includes("x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&amp;"), code);
  }
  assert.match(c.iframe, /sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"/);
  assert.match(c.iframe, /title="x&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;&amp; on W3GENT"/);
  assert.match(c.snippet, new RegExp(`data-w3gent-embed="${TOKEN}"`));
  assert.match(c.snippet, /<script src="https:\/\/w3gent\.vercel\.app\/embed\.js" async><\/script>$/);
});
