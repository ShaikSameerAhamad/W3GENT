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
