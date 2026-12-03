// community/watchable/ is the same checker W3GENT runs: byte-identical copies plus a small CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const norm = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the community checker's files equal the Worker's", () => {
  for (const f of ["watchable-check.js", "declaration.js", "safe-fetch.js", "watch-core.js"]) assert.equal(norm("../community/watchable/" + f), norm("../worker/src/" + f), f);
});

test("the CLI runs on its own and refuses a bad address", () => {
  const cli = fileURLToPath(new URL("../community/watchable/cli.mjs", import.meta.url));
  const none = spawnSync(process.execPath, [cli], { encoding: "utf8" });
  assert.equal(none.status, 2);
  assert.match(none.stderr, /node cli\.mjs https:\/\/your-site/);
  const bad = spawnSync(process.execPath, [cli, "https://10.0.0.1"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /FAIL {2}A valid \/\.well-known\/w3gent\.json/);
});
