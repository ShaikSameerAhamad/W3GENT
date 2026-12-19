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
  for (const s of ["cognizant-ai-labs/agentic-web", "295c757a81b70408c2fc8dce4f69ebde1fa45461", "Apache License 2.0"]) {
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
    "web/.official/",
    "worker/.dev.vars",
    ".env*",
    ".claude/",
    "*.blend",
    "*.zip",
    "**/node_modules/",
    "/docs/",
    "/assets/",
    "/TRACK_H_STATUS.md",
  ]) {
    assert.ok(lines.includes(entry), ".gitignore is missing " + entry);
  }
});

test("the README gives the public URL and points at no private file", () => {
  const text = read("README.md");
  assert.ok(text.includes("https://w3gent.vercel.app"));
  assert.doesNotMatch(text, /TRACK_H_STATUS|docs\/superpowers|`assets\//);
});

test("community pieces are Apache-2.0", () => {
  const text = read("community/LICENSE");
  assert.ok(text.includes("Apache License"));
  assert.ok(text.includes("Version 2.0, January 2004"));
});
