import { test } from "node:test";
import assert from "node:assert/strict";
import { backendAuthBody } from "../scripts/set-backend-key.mjs";

test("the production backend key never goes to the development target", () => {
  const body = JSON.parse(backendAuthBody("v".repeat(64)));
  assert.deepEqual(body.target, ["production", "preview"]);
  assert.equal(body.type, "encrypted");
  assert.equal(body.key, "BACKEND_AUTH");
});
