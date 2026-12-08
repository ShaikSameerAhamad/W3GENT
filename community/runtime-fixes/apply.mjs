#!/usr/bin/env node
// Applies the checked fixes in edits.mjs to a copy of the official runtime folder.
//   node apply.mjs <runtime-dir> [--utc-offset 330]
// Every edit is checked first: if any needle is missing or repeated, or an edited file would not parse,
// it throws and writes nothing. A folder already fixed is left alone. To undo, restore the folder.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { EDITS, MODULES } from "./edits.mjs";

export { EDITS };
export const MARKER = "runtime-fixes.json";
const HERE = path.dirname(fileURLToPath(import.meta.url));

export function applyFixes(runtimeDir, { utcOffsetMinutes = null } = {}) {
  if (fs.existsSync(path.join(runtimeDir, MARKER))) return { applied: [], already: true };
  if (utcOffsetMinutes !== null && !(Number.isInteger(utcOffsetMinutes) && Math.abs(utcOffsetMinutes) <= 840)) throw Error("utcOffsetMinutes must be whole minutes between -840 and 840");

  // Everything is worked out in memory first.
  const out = new Map();
  for (const [name, edits] of Object.entries(EDITS)) {
    const file = path.join(runtimeDir, name);
    if (!fs.existsSync(file)) throw Error(`Not the supported runtime: ${name} is missing in ${runtimeDir}`);
    let text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    for (const [needle, replacement] of edits) {
      const count = text.split(needle).length - 1;
      if (count !== 1) throw Error(`Not the supported runtime: ${name} has ${count === 0 ? "no" : count} match for ${JSON.stringify(needle.slice(0, 60))}. Nothing was changed.`);
      text = text.replace(needle, () => replacement);
    }
    out.set(file, text);
  }
  for (const [source, target] of Object.entries(MODULES)) {
    let text = fs.readFileSync(path.join(HERE, source), "utf8");
    if (source === "when.js") text = text.replace("const FIXED_OFFSET = null;", `const FIXED_OFFSET = ${utcOffsetMinutes};`);
    out.set(path.join(runtimeDir, target), text);
  }

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-fixes-"));
  try {
    for (const [file, text] of out) {
      const probe = path.join(scratch, path.basename(file).replace(/\.js$/, ".mjs"));
      fs.writeFileSync(probe, text);
      const check = spawnSync(process.execPath, ["--check", probe], { encoding: "utf8" });
      if (check.status !== 0) throw Error(`${path.basename(file)} would not parse after the fixes. Nothing was changed.\n${check.stderr}`);
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }

  for (const [file, text] of out) fs.writeFileSync(file, text);
  fs.writeFileSync(path.join(runtimeDir, MARKER), JSON.stringify({ fixes: Object.keys(EDITS), utcOffsetMinutes }, null, 2) + "\n");
  return { applied: Object.keys(EDITS), already: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, ...rest] = process.argv.slice(2);
  const at = rest.indexOf("--utc-offset");
  if (!dir || (at >= 0 && rest[at + 1] === undefined)) {
    console.error("Usage: node apply.mjs <runtime-dir> [--utc-offset 330]");
    process.exit(2);
  }
  try {
    const r = applyFixes(path.resolve(dir), { utcOffsetMinutes: at >= 0 ? Number(rest[at + 1]) : null });
    console.log(r.already ? "Already applied; nothing changed." : `Applied fixes to ${r.applied.join(", ")}.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
