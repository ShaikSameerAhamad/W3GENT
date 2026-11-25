import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("license is Apache-2.0", () => {
  const text = read("LICENSE");
  assert.ok(text.includes("Apache License"));
  assert.ok(text.includes("Version 2.0, January 2004"));
});

test("NOTICE credits the vendored runtime", () => {
  const text = read("NOTICE");
  for (const s of ["cognizant-ai-labs/agentic-web", "e34299792cb85f6eb27fed896fdedf65880b458b", "Apache License 2.0"]) {
    assert.ok(text.includes(s), "NOTICE is missing " + s);
  }
});

test("contributor agreement allows relicensing", () => {
  assert.ok(read("CONTRIBUTING.md").includes("relicense"));
});

test("generated and secret files are ignored", () => {
  const lines = read(".gitignore").split(/\r?\n/).map((l) => l.trim());
  for (const entry of [
    "web/public/runtime/",
    "web/public/w3gent.network.json",
    "web/public/agent-manifest.json",
    "web/public/embed.js",
    "web/.official/",
    "worker/.dev.vars",
    ".env*",
    ".claude/settings.local.json",
    "*.blend",
    "*.zip",
    "**/node_modules/",
    "assets/gauntlet/deliverables/",
    "assets/gauntlet/source/original/",
    "assets/gauntlet/preview/models/",
  ]) {
    assert.ok(lines.includes(entry), ".gitignore is missing " + entry);
  }
});

test("status tracker exists", () => {
  assert.ok(read("TRACK_H_STATUS.md").includes("W3GENT public URL: https://w3gent.vercel.app"));
});

test("community pieces are Apache-2.0", () => {
  const text = read("community/LICENSE");
  assert.ok(text.includes("Apache License"));
  assert.ok(text.includes("Version 2.0, January 2004"));
});
