// A shop backend is deployed only when the admin secrets are there as Secrets: a deploy removes
// dashboard Text variables (keep_vars = false), which once wiped both admin passwords.
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingSecrets, REQUIRED } from "../scripts/deploy.mjs";

test("the admin password and session key are required", () => {
  assert.ok(REQUIRED.includes("ADMIN_PASSWORD"));
  assert.ok(REQUIRED.includes("ADMIN_SESSION_KEY"));
});

test("names missing from wrangler's secret list are reported; a full list passes", () => {
  const list = (...names) => JSON.stringify(names.map((name) => ({ name, type: "secret_text" })));
  assert.deepEqual(missingSecrets(list("ADMIN_SESSION_KEY", "BACKEND_KEY")), ["ADMIN_PASSWORD"]);
  assert.deepEqual(missingSecrets(list(...REQUIRED, "NVIDIA_API_KEY")), []);
  // A list that can't be read is treated as all missing, so the deploy stops.
  assert.deepEqual(missingSecrets("not json"), REQUIRED);
});
