// The fixes apply to a clean copy of the pinned runtime, a second run changes nothing, and a damaged
// runtime is left exactly as it was.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyFixes, EDITS } from "./apply.mjs";
import { resolveDay, resolveDates, datedSchema } from "./when.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PIN = "295c757a81b70408c2fc8dce4f69ebde1fa45461";
const RUNTIME = "skills/agentify-website/runtime";

// A clean runtime: W3GENT's build copy, a provider site's copy, or (in CI) a fresh fetch of the pin.
function pristine() {
  for (const dir of ["web/.official", "provider-sites/.build/voltparts/.official"]) {
    const p = path.join(ROOT, dir, RUNTIME);
    if (fs.existsSync(path.join(p, "engine.js"))) return p;
  }
  if (!process.env.CI) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "official-"));
  const git = (...a) => spawnSync("git", ["-c", "core.autocrlf=false", ...a], { cwd: dir, stdio: "pipe" });
  git("init", "-q");
  git("fetch", "-q", "--depth", "1", "https://github.com/cognizant-ai-labs/agentic-web.git", PIN);
  git("checkout", "-q", "FETCH_HEAD");
  return path.join(dir, RUNTIME);
}
const source = pristine();
const skip = source ? false : "no local copy of the pinned runtime (set CI=1 to fetch it)";

// A copy in a folder whose name has spaces, as on many Windows machines.
function copy() {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "runtime fixes ")), "my runtime");
  fs.cpSync(source, dir, { recursive: true });
  return dir;
}
const snapshot = (dir) => Object.fromEntries(Object.keys(EDITS).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));

test("applies to the pinned runtime, and every edited file still parses", { skip }, () => {
  const dir = copy();
  const { applied } = applyFixes(dir);
  assert.deepEqual(applied.sort(), Object.keys(EDITS).sort());
  for (const f of [...Object.keys(EDITS), "fix-when.js", "fix-shape.js"]) {
    assert.equal(spawnSync(process.execPath, ["--check", path.join(dir, f)]).status, 0, f);
  }
  const runner = fs.readFileSync(path.join(dir, "runner.js"), "utf8");
  assert.ok(runner.includes("datedSchema(action.inputSchema)"));
  assert.match(runner, /not a timeout or an error/);
  assert.match(fs.readFileSync(path.join(dir, "engine.js"), "utf8"), /this\.declined\?\.has\(info\.peerOrigin\)/);
});

test("a site's own write is shown on its page first; a partner's write is left to the partner's window", { skip }, async () => {
  const dir = copy();
  applyFixes(dir);
  const { ActionRegistry } = await import(pathToFileURL(path.join(dir, "actions.js")).href);
  const { dispatchToolCall } = await import(pathToFileURL(path.join(dir, "runner.js")).href);
  const reg = new ActionRegistry();
  const base = "https://site.example";
  let ran = 0;
  const make = (name, effect, availability) => reg.register({ base, network: "n" }, { name, description: name, effect, availability, inputSchema: { type: "object", properties: { note: { type: "string" } } } }, async () => (ran++, { ok: true, reference: "R" + ran }));
  const call = async (isTop, ref, answer) => {
    const asked = [];
    const ctx = { isTop, baseOrigin: base, network: { name: "n" }, manifest: { actions: { agentTools: ["save", "look", "pay", "hold"] } }, actions: reg, confirmWebsiteActions: async (items) => (asked.push(items), answer) };
    const receipt = await dispatchToolCall(ctx, { kind: "website", ref }, { note: String(Math.random()) }, null, []);
    return { asked: asked.length, status: receipt.status };
  };
  assert.deepEqual(await call(true, make("save", "write", "local-only"), false), { asked: 1, status: "cancelled" });
  assert.equal(ran, 0);
  assert.deepEqual(await call(true, make("pay", "irreversible", "local-only"), true), { asked: 1, status: "succeeded" });
  assert.deepEqual(await call(true, make("look", "read", "local-only"), false), { asked: 0, status: "succeeded" });
  assert.deepEqual(await call(false, make("hold", "write", "bridge"), false), { asked: 0, status: "succeeded" });
});

test("a second run says already applied and changes nothing", { skip }, () => {
  const dir = copy();
  applyFixes(dir);
  const before = snapshot(dir);
  const again = applyFixes(dir);
  assert.deepEqual(again.applied, []);
  assert.equal(again.already, true);
  assert.deepEqual(snapshot(dir), before);
});

test("one damaged needle throws and leaves every file unchanged", { skip }, () => {
  const dir = copy();
  const runner = path.join(dir, "runner.js");
  fs.writeFileSync(runner, fs.readFileSync(runner, "utf8").replace("{ actionContext, pickSlyData, proposalRefs }", "{ actionContext,  pickSlyData, proposalRefs }"));
  const before = snapshot(dir);
  assert.throws(() => applyFixes(dir), /runner\.js/);
  assert.deepEqual(snapshot(dir), before);
  assert.ok(!fs.existsSync(path.join(dir, "fix-when.js")));
});

test("the command line applies a fixed time zone", { skip }, () => {
  const dir = copy();
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./apply.mjs", import.meta.url)), dir, "--utc-offset", "330"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Applied/);
  assert.match(fs.readFileSync(path.join(dir, "fix-when.js"), "utf8"), /const FIXED_OFFSET = 330;/);
  const again = spawnSync(process.execPath, [fileURLToPath(new URL("./apply.mjs", import.meta.url)), dir], { encoding: "utf8" });
  assert.match(again.stdout, /already applied/i);
});

test("the applied date module resolves words in its time zone", { skip }, async () => {
  const dir = copy();
  applyFixes(dir, { utcOffsetMinutes: 330 });
  const mod = await import(pathToFileURL(path.join(dir, "fix-when.js")).href);
  // 20:00 UTC on 8 Dec is already 9 Dec in India.
  assert.equal(mod.resolveDay("today", Date.parse("2026-12-08T20:00:00Z")), "2026-12-09");
});

test("W3GENT's build copy is the same as these files", async () => {
  const { FILES, WEB_COPY } = await import("./copy-to-web.mjs");
  const read = (f) => fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");
  for (const f of FILES) assert.equal(read(path.join(WEB_COPY, f)), read(fileURLToPath(new URL("./" + f, import.meta.url))), `${f} differs: run node community/runtime-fixes/copy-to-web.mjs`);
});

// The same values as web/tests/w3-when.test.mjs, with India's offset given.
const NOW = Date.parse("2026-12-08T20:00:00Z"); // already 9 Dec, a Wednesday, in India
test("resolveDay with offset 330", () => {
  assert.equal(resolveDay("today", NOW, 330), "2026-12-09");
  assert.equal(resolveDay("kal", NOW, 330), "2026-12-10");
  assert.equal(resolveDay("Tomorrow", NOW, 330), "2026-12-10");
  assert.equal(resolveDay("friday", NOW, 330), "2026-12-11");
  assert.equal(resolveDay("next wednesday", NOW, 330), "2026-12-16");
  assert.equal(resolveDay("2026-12-20", NOW, 330), "2026-12-20");
  assert.equal(resolveDay("today", NOW, 0), "2026-12-08");
});

test("only date fields are resolved, and a schema without one is returned as is", () => {
  assert.deepEqual(resolveDates({ serviceId: "kal", date: "tomorrow", quantity: 1 }, NOW, 330), { serviceId: "kal", date: "2026-12-10", quantity: 1 });
  const plain = { type: "object", properties: { sku: { type: "string" } } };
  assert.equal(datedSchema(plain, NOW, 330), plain);
  assert.match(datedSchema({ type: "object", properties: { date: { type: "string", description: "Day." } } }, NOW, 330).properties.date.description, /^Day\. .*Today is 2026-12-09\.$/);
});
