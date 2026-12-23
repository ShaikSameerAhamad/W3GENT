// W3GENT's own build deploys only web/, so it uses a copy of these files in web/agent/runtime-fixes.
// Run this after changing them: node community/runtime-fixes/copy-to-web.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const FILES = ["apply.mjs", "edits.mjs", "otari-sign-in.mjs", "visitor-time.mjs", "when.js", "shape.js"];
const here = path.dirname(fileURLToPath(import.meta.url));
export const WEB_COPY = path.join(here, "..", "..", "web", "agent", "runtime-fixes");

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(WEB_COPY, { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(here, f), path.join(WEB_COPY, f));
  console.log("Copied to web/agent/runtime-fixes: " + FILES.join(", "));
}
