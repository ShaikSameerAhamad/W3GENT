#!/usr/bin/env node
// "Test my feed" from a terminal, with Node 22 and nothing to install:
//   node cli.mjs https://your-site.example
import { checkWatchable } from "./watchable-check.js";

let origin = null;
try {
  origin = new URL(process.argv[2]).origin;
} catch {}
if (!origin) {
  console.error("Usage: node cli.mjs https://your-site.example");
  process.exit(2);
}
const r = await checkWatchable(origin);
for (const c of r.checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.label}${c.action ? ` (${c.action})` : ""}${c.pass ? "" : `\n      ${c.fix}`}`);
console.log(r.ok ? "\nW3GENT can watch this site." : "\nNot watchable yet.");
process.exitCode = r.ok ? 0 : 1;
