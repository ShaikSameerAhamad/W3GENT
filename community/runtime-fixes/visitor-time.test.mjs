// The time a visitor spends in a partner's window, or on any dialog, is theirs: the message's 90-second
// clock is held, held calls nest, and the deadline moves on by exactly the time it was held.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyVisitorTime, VISITOR_TIME } from "./visitor-time.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const RUNTIME = "skills/agentify-website/runtime";
const source = ["web/.official", "provider-sites/.build/voltparts/.official"].map((d) => path.join(ROOT, d, RUNTIME)).find((p) => fs.existsSync(path.join(p, "runner.js")));
const skip = source ? false : "no local copy of the pinned runtime";

function fixed() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "visitor-time-"));
  fs.cpSync(source, dir, { recursive: true });
  applyVisitorTime(dir);
  return dir;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("a held clock does not run out, and the deadline moves on by the time it was held", { skip }, async () => {
  const { DeadlineClock } = await import(pathToFileURL(path.join(fixed(), "runner.js")).href);
  const composition = { deadline: Date.now() + 60 };
  const clock = new DeadlineClock(composition);
  const before = composition.deadline;
  clock.hold();
  await sleep(120);
  assert.equal(clock.signal.aborted, false, "the visitor's time is not the agents'");
  clock.release();
  assert.ok(composition.deadline - before >= 110 && composition.deadline - before < 400, `moved by ${composition.deadline - before}ms`);
  await sleep(150);
  assert.equal(clock.signal.aborted, true, "the clock runs again after release");
  clock.end();
});

test("holds nest: a dialog closing inside a partner's window does not restart the clock", { skip }, async () => {
  const { DeadlineClock } = await import(pathToFileURL(path.join(fixed(), "runner.js")).href);
  const composition = { deadline: Date.now() + 50 };
  const clock = new DeadlineClock(composition);
  const before = composition.deadline;
  clock.hold(); // the partner's window
  clock.hold(); // a dialog inside it
  clock.release();
  clock.resume(); // anything else asking the clock to run
  await sleep(120);
  assert.equal(clock.signal.aborted, false, "still held by the window");
  clock.release();
  const moved = composition.deadline - before;
  assert.ok(moved >= 110 && moved < 400, `counted once: moved by ${moved}ms`);
  clock.release(); // an extra release changes nothing
  assert.equal(composition.deadline - before, moved);
  clock.end();
});

test("dialogs and windows both hold the clock", { skip }, () => {
  const dir = fixed();
  const engine = fs.readFileSync(path.join(dir, "engine.js"), "utf8");
  const runner = fs.readFileSync(path.join(dir, "runner.js"), "utf8");
  assert.match(engine, /clock\.hold\(\);\s*\n\s*try \{\s*\n\s*return await ask\(\);/);
  assert.match(runner, /clock\?\.hold\(\);\n\s*let receipts;\n\s*try \{ receipts = await ctx\.actions\.execute\(plan, confirm, crypto\.randomUUID\(\)\); \} finally \{ clock\?\.release\(\); \}/);
  assert.equal(runner.includes("const receipts = await ctx.actions.execute("), false);
});

test("a changed runtime is refused and left as it was", { skip }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "visitor-time-"));
  fs.cpSync(source, dir, { recursive: true });
  const runner = path.join(dir, "runner.js");
  fs.writeFileSync(runner, fs.readFileSync(runner, "utf8").replace("  pause() {", "  stop() {"));
  const before = Object.fromEntries(Object.keys(VISITOR_TIME).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")]));
  assert.throws(() => applyVisitorTime(dir), /visitor time/);
  for (const f of Object.keys(VISITOR_TIME)) assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), before[f], f);
});
