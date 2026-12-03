// Build step: one checked edit to the pinned runtime in public/runtime. NVIDIA joins the provider
// presets in ui.js, through the owner's BYOK relay. The site's free demo AI needs no patch: the
// manifest declares llm_router.publisher_funded. The edit throws if its needle is missing.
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

const PROVIDERS = "export const API_KEY_PROVIDERS = [";
function edit(file, transform) {
  const before = fs.readFileSync(file, "utf8");
  const after = transform(before);
  fs.writeFileSync(file, after);
}

function need(text, needle, file) {
  if (!text.includes(needle)) throw Error(`Foundation hook missing in ${path.basename(file)}: ${needle.slice(0, 60)}`);
}

export function applyFoundation(runtimeDir) {
  const ui = path.join(runtimeDir, "ui.js");
  const uiText = fs.readFileSync(ui, "utf8");
  need(uiText, PROVIDERS, ui);
  if (uiText.includes(NVIDIA_PROVIDER.router)) throw Error("Foundation patch already applied to ui.js");
  edit(ui, (s) => s.replace(PROVIDERS, PROVIDERS + "\n  " + JSON.stringify(NVIDIA_PROVIDER) + ","));
  const check = spawnSync(process.execPath, ["--check", ui], { encoding: "utf8" });
  if (check.status !== 0) throw Error("Syntax check " + ui + ": " + check.stderr);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applyFoundation(path.join(process.cwd(), "public", "runtime"));
  console.log("Foundation patch applied: NVIDIA preset");
}
