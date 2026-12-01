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

// Plans 5–6 built sharing and watches; O1 moved the old Overview into the shell and the site area.
// No page says a feature is being built, and both stay one click away.
const readComponent = (p) => readFileSync(new URL("../src/components/" + p, import.meta.url), "utf8");
test("nothing in the app says sharing or watching is being built", () => {
  for (const p of ["app/page.tsx", "app/s/[siteId]/page.tsx", "app/s/[siteId]/actions/page.tsx"]) assert.ok(!/being built/.test(read(p)), p);
});
test("the shell links to Watches and each site's Actions & kit; onboarding links to Watches", () => {
  const shell = readComponent("shell/AppShell.tsx");
  assert.ok(shell.includes('href: "/app/watches"'));
  assert.ok(shell.includes('base + "/actions"'));
  assert.ok(readComponent("onboarding/Onboarding.tsx").includes('href="/app/watches"'));
});

// O1 final review: an alert's "Actions & kit" link opens the provider's own site, not the last one opened.
test("alert and Watches links never send people to whichever site was opened last", () => {
  const act = readComponent("app/WatchEventAct.tsx");
  assert.ok(!act.includes('href="/app/capabilities"'));
  assert.ok(act.includes("/app/s/${w.siteId}/actions"));
  assert.ok(!read("app/watches/page.tsx").includes('href="/app/capabilities"'));
});
