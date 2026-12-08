import test from "node:test";
import assert from "node:assert/strict";
import { reasonSentence } from "../src/lib/agentic/reasons.js";
import { ALLOWED_ROUTES, routeTimeout } from "../src/server/backend.js";

// Open 3: every reason the Worker gives for a shop watch has its own plain sentence, never the raw code.
test("each shop watch refusal reads as a plain sentence", () => {
  const generic = reasonSentence("something_unknown_xyz");
  for (const reason of ["not_a_product_page", "declared", "not_readable", "price_range", "product_not_found", "too_many", "blocked"]) {
    const s = reasonSentence(reason);
    assert.ok(s && s !== generic, `${reason} has its own sentence`);
    assert.ok(!/\b[a-z]+_[a-z_]+\b/.test(s), `${reason} shows no raw code`);
    assert.match(s, /[.!]$/);
  }
});

test("the shop watch routes pass the proxy, with the slow timeout", () => {
  for (const path of ["watches/shop/draft", "watches/shop"]) {
    assert.ok(ALLOWED_ROUTES.some((r) => r.method === "POST" && r.path === path), path);
    assert.equal(routeTimeout("POST", path, { normal: 1, slow: 2 }), 2);
  }
});
