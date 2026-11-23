import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHARED = join(ROOT, "shared");
const SITES = ["voltparts", "mendwell"];

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

test("shared/ is not empty", () => {
  assert.ok(listFiles(SHARED).length > 0, "shared/ has no files");
});

test("every shared file is byte-identical in both sites", () => {
  for (const file of listFiles(SHARED)) {
    const rel = relative(SHARED, file);
    for (const site of SITES) {
      const copy = join(ROOT, site, rel);
      assert.ok(existsSync(copy), `${site}/${rel} is missing; run node scripts/sync-shared.mjs`);
      assert.ok(readFileSync(copy).equals(readFileSync(file)), `${site}/${rel} differs from shared/; run node scripts/sync-shared.mjs`);
    }
  }
});
