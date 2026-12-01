// O1 final review: a site's shares are matched by the site they were made from, so a share whose
// action the site no longer declares (its link still works) stays listed and can be revoked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sharesOfSite } from "../src/lib/app/shares.js";

const site = { networkUrl: "https://v.example/parts" };
const share = (id, networkUrl, capabilityId) => ({ id, capabilityId, provider: { name: "V", origin: "https://v.example", networkUrl } });

test("shares of a site include ones whose capability record is gone", () => {
  const list = [share("shr_1", "https://v.example/parts", "cap_kept"), share("shr_2", "https://v.example/parts", "cap_dropped"), share("shr_3", "https://other.example/x", "cap_kept")];
  assert.deepEqual(sharesOfSite(list, site).map((s) => s.id), ["shr_1", "shr_2"]);
});
test("another network on the same origin isn't this site", () => {
  assert.deepEqual(sharesOfSite([share("shr_1", "https://v.example/other", "c")], site), []);
  assert.deepEqual(sharesOfSite([], site), []);
});
