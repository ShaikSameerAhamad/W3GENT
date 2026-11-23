// Builds a site the way Vercel does, in a scratch copy, so the in-place patch steps
// (patch-runtime.mjs edits public/app.js and public/index.html) never touch the source.
// Usage: node scripts/build-local.mjs voltparts|mendwell   → output in .build/<site>/public
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const site = process.argv[2];
if (!["voltparts", "mendwell"].includes(site)) {
  console.error("usage: node scripts/build-local.mjs voltparts|mendwell");
  process.exit(2);
}
const out = join(ROOT, ".build", site);
rmSync(out, { recursive: true, force: true });
const skip = new Set([".official", ".vercel", "node_modules"]);
cpSync(join(ROOT, site), out, { recursive: true, filter: (src) => !skip.has(src.split(/[\/]/).pop()) });
// Windows git converts checkouts to CRLF; the patch needles are LF, as on Vercel's Linux builders.
const env = { ...process.env, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.autocrlf", GIT_CONFIG_VALUE_0: "false" };
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(npm, ["run", "build"], { cwd: out, env, stdio: "inherit", shell: process.platform === "win32" });
process.exit(result.status ?? 1);
