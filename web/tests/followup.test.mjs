// The action an alert offers: the watch's site's own, or, for a watch started in the chat (no
// site record yet), the same action read from that provider's bridge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { followupFor } from "../src/lib/app/followup.js";

const V = "https://voltparts-agentic.vercel.app";
const cap = (over) => ({ id: "cap_1", siteId: "site_a", actionName: "reserve_part", bridgeUrl: V + "/bridge/action-bridge.html", ...over });

test("a linked watch uses its own site's action", () => {
  const w = { siteId: "site_a", followupAction: "reserve_part", provider: { origin: V } };
  assert.equal(followupFor(w, [cap({ siteId: "site_b", id: "x" }), cap()])?.id, "cap_1");
});

test("a chat watch (no site) uses the same provider's action, matched by its bridge origin", () => {
  const w = { siteId: null, followupAction: "reserve_part", provider: { origin: V } };
  assert.equal(followupFor(w, [cap()])?.id, "cap_1");
  assert.equal(followupFor(w, [cap({ bridgeUrl: "https://voltparts-agentic.vercel.app.evil.example/bridge/x" })]), null);
  assert.equal(followupFor(w, [cap({ actionName: "get_part_availability" })]), null);
});

test("no follow-up action, no capabilities: nothing", () => {
  assert.equal(followupFor({ siteId: null, followupAction: null, provider: { origin: V } }, [cap()]), null);
  assert.equal(followupFor({ siteId: null, followupAction: "reserve_part", provider: { origin: V } }, undefined), null);
});
