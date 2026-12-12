// The "prove you run this site" guide: where the file goes for each kind of host, and the file itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOSTS, placeFor, fileText, FILE_PATH } from "../src/lib/app/verify-steps.js";

test("every common kind of host has a plain place to put the file", () => {
  assert.deepEqual(HOSTS.map((h) => h.id), ["vercel", "netlify", "github-pages", "wordpress", "other"]);
  assert.equal(FILE_PATH, ".well-known/w3gent-verify.txt");
  assert.equal(placeFor("vercel").where, "public/.well-known/w3gent-verify.txt");
  assert.match(placeFor("github-pages").note, /\.nojekyll/);
  assert.match(placeFor("wordpress").where, /\.well-known\/w3gent-verify\.txt$/);
  for (const h of HOSTS) assert.ok(placeFor(h.id).where && h.label, h.id);
  assert.equal(placeFor("unknown").where, placeFor("other").where);
});

test("the downloaded file is exactly the line and a newline", () => {
  assert.equal(fileText("w3gent-verify=" + "a".repeat(32)), "w3gent-verify=" + "a".repeat(32) + "\n");
});
