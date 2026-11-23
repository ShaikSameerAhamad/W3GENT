// Build step: two checked edits to the pinned runtime in public/runtime.
// 1. llm.js: a page may call its own site's /api/llm/ router without a key (owner-funded
//    free demo AI). Every other router still needs a key, exactly as before.
// 2. ui.js: NVIDIA joins the provider presets, through the owner's BYOK relay.
// Each edit throws if its needle is missing, so a runtime change fails the build loudly.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const NVIDIA_PROVIDER = {
  name: "NVIDIA",
  keyUrl: "https://build.nvidia.com",
  router: "https://w3gent-nvidia-router.vercel.app/api",
  model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
  keyPrefixes: ["nvapi-"],
  accessNote: "Free tier",
};

const KEY_CHECK = 'if (!this.mock && (!this.apiKey || this.apiKey === "demo")) {';
const CLASS = "export class LlmClient";
const OWN_ROUTER = `// W3GENT foundation patch: the site's own /api/llm/ endpoint holds the owner's key server-side.
export function isOwnFreeRouter(url) {
  try {
    if (typeof location === "undefined") return false;
    const target = new URL(url, location.href);
    return target.origin === location.origin && target.pathname.startsWith("/api/llm/");
  } catch {
    return false;
  }
}

`;
const PROVIDERS = "export const API_KEY_PROVIDERS = [";
// The chat UI checks for a key twice: when the panel mounts and before a send.
const UI_IMPORT = 'import { ChatMessageType } from "./kernel.js";';
const MOUNT_GATE = 'const needsByok = !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo");';
const SEND_GATE = 'if (requireActiveKey && !engine.mockLLM && (!engine.byokKey || engine.byokKey === "demo")) {';
const FREE = " && !isOwnFreeRouter(engine.userRouter?.baseUrl)";

function edit(file, transform) {
  const before = fs.readFileSync(file, "utf8");
  const after = transform(before);
  fs.writeFileSync(file, after);
}

function need(text, needle, file) {
  if (!text.includes(needle)) throw Error(`Foundation hook missing in ${path.basename(file)}: ${needle.slice(0, 60)}`);
}

export function applyFoundation(runtimeDir) {
  const llm = path.join(runtimeDir, "llm.js");
  const ui = path.join(runtimeDir, "ui.js");
  const llmText = fs.readFileSync(llm, "utf8");
  const uiText = fs.readFileSync(ui, "utf8");
  need(llmText, KEY_CHECK, llm);
  need(llmText, CLASS, llm);
  need(uiText, PROVIDERS, ui);
  need(uiText, UI_IMPORT, ui);
  need(uiText, MOUNT_GATE, ui);
  need(uiText, SEND_GATE, ui);
  if (uiText.includes(NVIDIA_PROVIDER.router)) throw Error("Foundation patch already applied to ui.js");
  edit(llm, (s) => s.replace(KEY_CHECK, 'if (!this.mock && (!this.apiKey || this.apiKey === "demo") && !isOwnFreeRouter(this.baseUrl)) {').replace(CLASS, OWN_ROUTER + CLASS));
  edit(ui, (s) => s
    .replace(PROVIDERS, PROVIDERS + "\n  " + JSON.stringify(NVIDIA_PROVIDER) + ",")
    .replace(UI_IMPORT, UI_IMPORT + '\nimport { isOwnFreeRouter } from "./llm.js";')
    .replace(MOUNT_GATE, MOUNT_GATE.slice(0, -1) + FREE + ";")
    .replace(SEND_GATE, SEND_GATE.slice(0, -3) + FREE + ") {"));
  for (const file of [llm, ui]) {
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) throw Error("Syntax check " + file + ": " + check.stderr);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applyFoundation(path.join(process.cwd(), "public", "runtime"));
  console.log("Foundation patch applied: free own-site router, NVIDIA preset");
}
