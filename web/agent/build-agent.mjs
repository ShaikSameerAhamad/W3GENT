// Builds W3GENT's public agent bundle into web/public:
//   1. the pinned Cognizant runtime (copied, never edited by hand; patched only by checked scripts),
//   2. agent-manifest.json from its template, with W3GENT's origin filled in,
//   3. w3gent.network.json compiled and checked from w3gent.hocon by Cognizant's build_network.mjs.
// Usage: node agent/build-agent.mjs   (env W3GENT_ORIGIN, default https://w3gent.vercel.app)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applyFoundation } from "./patches/patch-foundation.mjs";
import { renderCallers, callersFromEnv } from "./callers.mjs";

export const RUNTIME_PIN = "e34299792cb85f6eb27fed896fdedf65880b458b";
const REPO = "https://github.com/cognizant-ai-labs/agentic-web.git";
// Windows git converts checkouts to CRLF; patch anchors are LF, as on Vercel's Linux builders.
const GIT_ENV = { ...process.env, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.autocrlf", GIT_CONFIG_VALUE_0: "false" };

function run(bin, args, cwd, quiet) {
  const r = spawnSync(bin, args, { cwd, env: GIT_ENV, stdio: quiet ? "pipe" : "inherit", encoding: "utf8" });
  if (r.error || r.status !== 0) throw Error(`Build failed: ${bin} ${args.join(" ")}\n${r.stdout || ""}${r.stderr || ""}`);
  return r;
}

function head(dir) {
  return spawnSync("git", ["rev-parse", "HEAD"], { cwd: dir, encoding: "utf8" }).stdout.trim();
}

// Plain browser modules W3GENT's public files import (served from /w3gent/), copied from src/.
// start-watch.js and what it imports serve W3GENT's start_watch window (Plan 7).
const BROWSER_MODULES = ["export.js", "order.js", "start-watch.js", "push-client.js", "reasons.js"];
const SRC_AGENTIC = fileURLToPath(new URL("../src/lib/agentic/", import.meta.url));

export function copyBrowserModules(webRoot) {
  const out = path.join(webRoot, "public", "w3gent");
  fs.mkdirSync(out, { recursive: true });
  for (const f of BROWSER_MODULES) fs.copyFileSync(path.join(SRC_AGENTIC, f), path.join(out, f));
}

export function renderManifest(templateText, origin) {
  const text = templateText.replaceAll("{{ORIGIN}}", origin.replace(/\/$/, ""));
  JSON.parse(text);
  return text;
}

function officialSource(webRoot, offlineDir, quiet) {
  if (offlineDir) {
    if (head(offlineDir) !== RUNTIME_PIN) throw Error("Official runtime mismatch");
    return offlineDir;
  }
  const dir = path.join(webRoot, ".official");
  if (fs.existsSync(path.join(dir, ".git")) && head(dir) === RUNTIME_PIN) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  run("git", ["init", "-q"], dir, quiet);
  run("git", ["remote", "add", "origin", REPO], dir, quiet);
  run("git", ["fetch", "-q", "--depth", "1", "origin", RUNTIME_PIN], dir, quiet);
  run("git", ["checkout", "-q", "--force", "--detach", "FETCH_HEAD"], dir, quiet);
  if (head(dir) !== RUNTIME_PIN) throw Error("Official runtime mismatch");
  return dir;
}

function normalizeLineEndings(dir) {
  for (const name of fs.readdirSync(dir, { recursive: true })) {
    const file = path.join(dir, String(name));
    if (!/\.(m?js|json|html|css)$/.test(file) || !fs.statSync(file).isFile()) continue;
    const text = fs.readFileSync(file, "utf8");
    if (text.includes("\r\n")) fs.writeFileSync(file, text.replace(/\r\n/g, "\n"));
  }
}

export function buildAgent({ webRoot, origin = process.env.W3GENT_ORIGIN || "https://w3gent.vercel.app", offlineDir, quiet = false } = {}) {
  const pub = path.join(webRoot, "public");
  const official = officialSource(webRoot, offlineDir, quiet);
  const skill = path.join(official, "skills", "agentify-website");

  const runtime = path.join(pub, "runtime");
  fs.rmSync(runtime, { recursive: true, force: true });
  fs.cpSync(path.join(skill, "runtime"), runtime, { recursive: true });
  // The pizza example's runner and CRUSE parser add render_cruse, as the provider sites use.
  for (const file of ["runner.js", "cruse.js"]) {
    const source = path.join(official, "examples", "pizza_restaurant_agentified", "runtime", file);
    if (!fs.existsSync(source)) throw Error("Official CRUSE reference missing: " + file);
    fs.copyFileSync(source, path.join(runtime, file));
  }
  normalizeLineEndings(runtime);
  applyFoundation(runtime);

  copyBrowserModules(webRoot);
  const template = fs.readFileSync(path.join(webRoot, "agent", "agent-manifest.template.json"), "utf8");
  fs.writeFileSync(path.join(pub, "agent-manifest.json"), renderManifest(template, origin));

  // Who may call start_watch (Plan 7); written before the build names bridge-actions.js.
  fs.mkdirSync(path.join(pub, "bridge"), { recursive: true });
  fs.writeFileSync(path.join(pub, "bridge", "callers.js"), renderCallers(callersFromEnv(process.env.W3GENT_WATCH_CALLERS), { origin }));

  const builder = path.join(skill, "scripts", "build_network.mjs");
  const args = [builder, path.join(pub, "w3gent.hocon"), "--manifest", path.join(pub, "agent-manifest.json")];
  const first = run(process.execPath, args, webRoot, quiet);
  const check = run(process.execPath, [...args, "--check"], webRoot, quiet);
  return { log: `${first.stdout || ""}${first.stderr || ""}${check.stdout || ""}${check.stderr || ""}` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildAgent({ webRoot: process.cwd() });
  console.log("W3GENT agent bundle built: runtime " + RUNTIME_PIN.slice(0, 7) + ", network checked");
}
