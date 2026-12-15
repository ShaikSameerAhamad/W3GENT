import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES as WORKER } from "../worker/src/listing-tags.js";
import { CATEGORIES as WEB } from "../web/src/lib/app/discover.js";

test("Discover's categories are the same list in the Worker and the web", () => {
  assert.deepEqual([...WEB], [...WORKER]);
});
