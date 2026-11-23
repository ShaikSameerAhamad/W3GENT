// Builds each site into .build/<site> when it has not been built yet (tests read the built output).
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
for (const site of ["voltparts", "mendwell"]) {
  if (existsSync(join(ROOT, ".build", site, "public", "runtime", "llm.js"))) continue;
  const r = spawnSync(process.execPath, [join(ROOT, "scripts", "build-local.mjs"), site], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
