// Plan 7: Mendwell's agent can call W3GENT (a partner network) to start a watch, and its page may
// read W3GENT's public files and frame W3GENT's bridge. VoltParts doesn't change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const W3GENT = "https://w3gent.vercel.app";
const NET = W3GENT + "/w3gent";
const network = JSON.parse(read("mendwell/public/repair_service.hocon"));
const front = network.tools.find((t) => t.name === "repair_assistant");

test("Mendwell's front agent can call W3GENT and says when", () => {
  assert.ok(front.tools.includes(NET), "the partner tool");
  assert.equal(network.link_labels[NET], "W3GENT");
  assert.match(front.instructions, /W3GENT can tell you when it's back\. Only if they agree, ask w3gent to watch it with the SKU, the field stock, the condition gt 0 and the provider https:\/\/voltparts-agentic\.vercel\.app; W3GENT's own window asks the visitor to confirm\./);
  assert.match(front.instructions, /never claim a watch started without its id, and never send names, emails or chat text/);
  assert.doesNotMatch(front.instructions, /unimplemented restock alerts/);
  assert.match(front.instructions, /Do not offer rescheduling\./);
  const manifest = JSON.parse(read("mendwell/public/agent-manifest.json"));
  assert.ok(manifest.allowed_peers.includes(W3GENT));
});

test("Mendwell's page may read W3GENT's files and frame its bridge", () => {
  const v = JSON.parse(read("mendwell/vercel.json"));
  for (const source of ["/((?!bridge/|admin).*)", "/bridge/(.*)"]) {
    const csp = v.headers.find((h) => h.source === source).headers.find((x) => /content-security-policy/i.test(x.key)).value;
    const dir = (name) => (csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(name + " ")) || "").split(" ").slice(1);
    assert.ok(dir("connect-src").includes(W3GENT), source + " connect-src");
    assert.ok(dir("frame-src").includes(W3GENT), source + " frame-src");
    assert.ok(!dir("connect-src").includes("*"));
  }
});

test("VoltParts doesn't call W3GENT", () => {
  const volt = JSON.parse(read("voltparts/public/parts_supply.hocon"));
  assert.ok(volt.tools.every((t) => !t.tools.includes(NET)));
});
