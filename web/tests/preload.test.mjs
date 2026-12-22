import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../src/app/" + p, import.meta.url), "utf8");

// Every page shares the root layout, including embeds framed on other sites: only the landing
// needs the globe's textures, so only the landing preloads them.
test("the root layout preloads nothing; the landing preloads its globe textures", () => {
  assert.ok(!read("layout.tsx").includes('rel="preload"'));
  for (const t of ["marble_albedo", "emission", "micro_normal"]) assert.ok(read("about/page.tsx").includes(`/textures/globe/${t}.webp`), t);
});

// Plans 5–6 built sharing and watches; O1 moved the old Overview into the shell and the site area.
// No page says a feature is being built, and both stay one click away.
const readComponent = (p) => readFileSync(new URL("../src/components/" + p, import.meta.url), "utf8");
test("nothing in the app says sharing or watching is being built", () => {
  for (const p of ["(shell)/page.tsx", "(shell)/app/s/[siteId]/page.tsx", "(shell)/app/s/[siteId]/actions/page.tsx"]) assert.ok(!/being built/.test(read(p)), p);
});
test("the sidebar links to Waits and each site's Actions & kit; onboarding links to Waits", () => {
  const side = readComponent("shell/Sidebar.tsx");
  assert.ok(side.includes('href: "/app/waits"'));
  assert.ok(side.includes('base + "/actions"'));
  assert.ok(readComponent("onboarding/Onboarding.tsx").includes('href="/app/waits"'));
});

// O1 final review: an alert's "Actions & kit" link opens the provider's own site, not the last one opened.
test("alert and Waits links never send people to whichever site was opened last", () => {
  const act = readComponent("app/WatchEventAct.tsx");
  assert.ok(!act.includes('href="/app/capabilities"'));
  assert.ok(act.includes("/app/s/${w.siteId}/actions"));
  for (const p of ["(shell)/app/waits/page.tsx", "(shell)/app/waits/new/page.tsx", "(shell)/app/waits/[id]/page.tsx"]) assert.ok(!read(p).includes('href="/app/capabilities"'), p);
});

// Refine Task 16 (feature map): Install the app is offered in Settings → Notifications as well as the Inbox.
test("Settings' Notifications tab offers Install W3GENT", () => {
  const s = read("(shell)/app/settings/page.tsx");
  assert.ok(s.includes('import { InstallOffer } from "@/components/shell/InstallSupport"'));
  assert.match(s, /tab === "notifications" \? \(\s*<>\s*<Notifications \/>\s*<InstallOffer/);
});
