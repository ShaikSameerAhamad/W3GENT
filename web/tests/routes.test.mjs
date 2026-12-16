import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGACY_REDIRECTS, waitUrl, alertUrl } from "../src/lib/app/routes.js";

test("every old app route redirects permanently to its new home", () => {
  assert.deepEqual(
    LEGACY_REDIRECTS.map((r) => [r.source, r.destination, r.permanent]),
    [
      ["/app/wait", "/app/waits/new", true],
      ["/app/wait/new", "/app/waits/new", true],
      ["/app/wait/:id", "/app/waits/:id", true],
      ["/app/watches", "/app/waits", true],
      ["/app/watches/:id", "/app/waits/:id", true],
      ["/app/watches/:id/event/:eid", "/app/waits/:id/alert/:eid", true],
      ["/app/trip", "/app/tour", true],
      ["/app/activity", "/app/settings#activity", true],
      ["/app/overview", "/app", true],
      ["/app", "/app/add-site", true],
    ],
  );
  // Only the old "Add a site" link (?add=1) leaves /app; the Dashboard itself stays.
  assert.deepEqual(LEGACY_REDIRECTS.at(-1).has, [{ type: "query", key: "add", value: "1" }]);
});

test("canonical wait and alert addresses", () => {
  assert.equal(waitUrl("w_1"), "/app/waits/w_1");
  assert.equal(alertUrl("w_1", "ev_2"), "/app/waits/w_1/alert/ev_2");
  assert.equal(waitUrl("a/b"), "/app/waits/a%2Fb");
});
