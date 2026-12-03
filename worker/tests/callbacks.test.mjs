// Differentiator 3: callbacks to the calling site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDeclaration } from "../src/declaration.js";

const MENDWELL = "https://mendwell-agentic.vercel.app";
const decl = (events) => ({
  version: "w3gent.capabilities/v1",
  provider: { name: "Mendwell", origin: MENDWELL, network_url: MENDWELL + "/repair_service" },
  capabilities: [],
  ...(events === undefined ? {} : { events }),
});

test("a declaration may name an events endpoint on its own origin", () => {
  const r = parseDeclaration(decl({ endpoint: MENDWELL + "/api/w3gent/events" }));
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(r.declaration.events, { endpoint: MENDWELL + "/api/w3gent/events" });
  assert.equal(parseDeclaration(decl()).declaration.events, null);
});

test("an endpoint elsewhere, without https, with credentials or extra keys is refused", () => {
  for (const events of [{ endpoint: "https://other.example/e" }, { endpoint: "http://mendwell-agentic.vercel.app/e" }, { endpoint: "https://a:b@mendwell-agentic.vercel.app/e" }, { endpoint: MENDWELL + "/e", secret: "x" }, { endpoint: 5 }, "x", null, {}])
    assert.equal(parseDeclaration(decl(events)).reason, "events", JSON.stringify(events));
});
