import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../src/app/" + p, import.meta.url), "utf8");

// Every page shares the root layout, including embeds framed on other sites: only the landing
// needs the globe's textures, so only the landing preloads them.
test("the root layout preloads nothing; the landing preloads its globe textures", () => {
  assert.ok(!read("layout.tsx").includes('rel="preload"'));
  for (const t of ["marble_albedo", "emission", "micro_normal"]) assert.ok(read("page.tsx").includes(`/textures/globe/${t}.webp`), t);
});

// Plan 5: sharing is built; the Overview says so and points to it (watches are still to come).
test("the Overview points to Capabilities and no longer says sharing is being built", () => {
  const overview = read("app/page.tsx");
  assert.ok(!/Sharing and watching are being built/.test(overview));
  assert.ok(overview.includes('href="/app/capabilities"'));
});

// Plan 6: watches are built; the Overview points to them and says nothing is still to come.
test("the Overview points to Watches and no longer says watches are being built", () => {
  const overview = read("app/page.tsx");
  assert.ok(!/being built/.test(overview));
  assert.ok(overview.includes('href="/app/watches"'));
});
