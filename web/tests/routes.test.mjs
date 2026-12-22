import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME, HOME_REWRITE, LEGACY_REDIRECTS, homePath, waitUrl, alertUrl } from "../src/lib/app/routes.js";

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
      ["/app/overview", "/", true],
      ["/app/sites", "/", true],
      ["/app", "/app/add-site", true],
      ["/app", "/", false],
    ],
  );
  // The old "Add a site" link (?add=1) is read before the Dashboard's own move to the home address.
  assert.deepEqual(LEGACY_REDIRECTS.at(-2).has, [{ type: "query", key: "add", value: "1" }]);
});

test("the Dashboard lives at the home address, whichever name the router reports", () => {
  assert.equal(HOME, "/");
  assert.deepEqual(HOME_REWRITE, { source: "/", destination: "/app" });
  for (const p of ["/", "/app", "/app/", "", null, undefined]) assert.equal(homePath(p), "/", String(p));
  assert.equal(homePath("/app/waits"), "/app/waits");
  assert.equal(homePath("/about"), "/about");
});

test("canonical wait and alert addresses", () => {
  assert.equal(waitUrl("w_1"), "/app/waits/w_1");
  assert.equal(alertUrl("w_1", "ev_2"), "/app/waits/w_1/alert/ev_2");
  assert.equal(waitUrl("a/b"), "/app/waits/a%2Fb");
});
