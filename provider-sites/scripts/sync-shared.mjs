// Copies every file under shared/ into both sites at the same relative path.
// Each Vercel project deploys its own folder, so shared code is committed in both.
import { cpSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SHARED = join(ROOT, "shared");
const SITES = ["voltparts", "mendwell"];

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

let copied = 0;
for (const file of listFiles(SHARED)) {
  const rel = relative(SHARED, file);
  for (const site of SITES) {
    const dest = join(ROOT, site, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(file, dest);
    copied++;
  }
}
console.log(`synced ${copied} files`);
