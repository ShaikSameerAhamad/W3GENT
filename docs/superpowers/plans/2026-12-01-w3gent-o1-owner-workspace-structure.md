# W3GENT O1: the owner workspace structure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild W3GENT's app around the site.
- A site switcher has "Your sites" (verified) and "Following".
- Each site has one area: Overview, Actions & kit, Health. Waiting and Callers arrive in O2.
- There's a small personal area, Explore, Settings, and an "Ask W3GENT" drawer.
- Onboarding takes a new owner from a pasted address to their site's Overview, with a real number, in under 30 seconds.
- Every feature that exists today moves into this structure, with nothing dropped and every old link still working.
- There's a public, read-only dashboard link per verified site (Health only in O1), and the landing page links to VoltParts' dashboard.
- No new analytics: those are O2.

**Architecture:**
- **The Worker** gains:
  - server file checks per added site, reusing `checkSiteFiles` from `site-check.js` and stored on the `sites` row;
  - `verified` on the site list;
  - dashboard tokens with a public read route.
- **The web app:**
  - **The app shell.** `web/src/app/app/layout.tsx` is rebuilt as a client shell: a top bar (switcher, Ask), a sectioned nav, a mobile bottom bar, and a drawer that keeps `AgentPanel` always mounted, so the runtime boots once and keeps its chat.
  - **The site area.** `web/src/app/app/s/[siteId]/layout.tsx` loads the site once into a React context. Its pages render pieces that today live in the 346-line `sites/[id]/page.tsx`, split into section components with no behaviour change.
  - **Old routes** redirect: static ones in `next.config` `redirects()`, and ones that depend on the last site through a tiny client page.
- **Mockups first.** The owner reviews clickable mockups (an Artifact) before any code lands.

**Tech Stack:** As Plans 1–7b. Next.js 15 App Router, Tailwind v4, the Cloudflare Worker and D1. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-01-w3gent-owner-workspace-design.md`:
- §5 (structure, routes, `/app` routing order, switcher, drawer, page rules, mobile, landing);
- §6 (onboarding);
- §7.1 (Overview: in O1, the Health card and the unverified state only);
- §7.4 (actions; the kit is O3);
- §7.5 (Health);
- §8 (verification inline);
- §9 (public dashboard);
- §16 (settled calls 1, 2, 5, 6, 7, 8).

It amends `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.5. Checklist: `docs/superpowers/plans/PRIORITIES.md`, "Owner workspace → O1".

## Global Constraints

- **Branch and commits.**
  - The branch is `feat/w3gent-owner-workspace`; it already holds the design commit `7a8e5de`.
  - Commits are authored as `shaiksameer5861@gmail.com` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - The user approves push and merge.
- **Migration numbering.** This plan takes `worker/migrations/0012_owner_workspace.sql`. The D1 plan's migration becomes `0013` when O2 runs.
- **Routes** (exact):
  - the site area is `/app/s/[siteId]` (Overview), `/app/s/[siteId]/actions` and `/app/s/[siteId]/health`;
  - personal: `/app/watches` and its alert pages, unchanged;
  - Explore: `/app/discover`, `/app/compare`, `/app/docs`;
  - `/app/settings`, which gains `#workspace`, `#activity` and `#public-files`;
  - the public dashboard is `/d/[token]`.
  - `/app/s/[siteId]/waiting`, `/callers` and `/app/inbox`, `/app/receipts` are **not** built in O1, and nothing links to them.
- **Redirects** (permanent, 308):
  - `/app/sites` → `/app`;
  - `/app/sites/:id` → `/app/s/:id`.
  - Client redirects:
    - `/app/capabilities` → `/app/s/<last site>/actions#shares`, or `/app` with no site;
    - `/app/list` → `/app/s/<last site>/health#listing`, or `/app` (onboarding) with no site;
    - `/app/activity` → `/app/settings#activity`.
  - A client redirect keeps the hash, and uses `router.replace`.
- **`/app` routing order** (design §5):
  1. the last opened verified site;
  2. otherwise, with any watch, `/app/watches`. In O2 this becomes the Inbox;
  3. otherwise, the last opened followed site;
  4. otherwise, onboarding.
  - "Last opened" is `localStorage["w3g_last_site"]`, set whenever a site area renders. A stale id falls through to the next rule.
- **Nav** (exact labels and order):
  - `YOUR SITE` (or `SITE` for a followed site): Overview · Actions & kit · Health;
  - `YOU`: Watches;
  - `EXPLORE`: Discover · Compare · Docs;
  - then Settings.
  - The unread alert badge stays on Watches (`data-testid="nav-unread"`).
  - The site section shows only when a site is open or the last site exists.
- **Switcher** (exact copy):
  - group headings "Your sites" and "Following";
  - a verified site shows a check mark with `aria-label="verified"`;
  - a followed site has the sub-line "Public view · Is this yours? Verify" (links to its `/health#verify`);
  - the foot is "+ Add a site" (opens onboarding as a dialog when a site exists, otherwise `/app`);
  - empty, it shows only "+ Add a site".
- **Ask drawer:**
  - the button reads "Ask W3GENT" on every `/app` page, and the `/` key opens it unless focus is in a text field;
  - it opens from the right on desktop (width 420 px) and as a full-screen sheet below 768 px;
  - Esc closes it;
  - focus moves into the drawer on open and back to the button on close;
  - `AgentPanel` is rendered once in the shell and only hidden (`hidden` plus `inert` when closed), **never unmounted**;
  - the drawer's slide respects `prefers-reduced-motion`.
- **Page rules:**
  - at most one intro line per page, followed by a "?" link (`aria-label="Help"`) to the matching Docs anchor;
  - loading shows a skeleton (`data-testid="skeleton"`); the text "Loading your workspace…" is gone;
  - each empty state names one next step.
- **Mobile, below 768 px:**
  - a top bar with the switcher and Ask;
  - the site section's links become a horizontally scrolling tab row;
  - a bottom bar with Watches, Explore (opens a sheet with Discover, Compare, Docs, Settings) and Ask.
- **Onboarding** (exact copy):
  - heading "See your agentic site the way the web sees it";
  - field label "Your site's address or network URL", button "Add site";
  - links "Here to watch something? Open Watches" (O1; O2 changes it to the Inbox) and "See a live dashboard" (only when `NEXT_PUBLIC_DEMO_DASHBOARD` is set);
  - the flow is today's List page flow: `parseSiteInput`, browser inspect and `readiness`, the consent card, `importSite` with the change review, then `router.push("/app/s/<id>")`.
- **The Overview Health card** (exact):
  - title "Health";
  - number "<passed> of <total> file checks pass", from the stored server file checks;
  - a sub-line "<k> actions other sites can call", counting capability records with `availability: "bridge"`;
  - "Verified" or "Not verified" · "Listed" or "Not listed";
  - a source line "Checked <relative time>";
  - the next step is the first failing check's fix sentence, linking to `/health#checks`; with nothing failing, "Run the full test" links to `/health#network`.
  - A site never checked, or checked more than 24 h ago, is checked when its Overview opens; the card shows its skeleton until then.
- **Unverified Overview:**
  - the Health card, then a card with the heading "Verify to see who's waiting and who calls you" and the verification stepper (§8) inline;
  - no other cards in O1.
- **Verified Overview in O1:** the Health card, plus "Since your last visit" with the copy "Nothing new since <date>." O2 fills it.
- **Server file checks:**
  - `POST /sites/:id/file-check` runs `checkSiteFiles(base, networkName, { allowLoopback: loopback(env) })` and stores `files_check` (JSON, the same shape listings store) and `files_checked_at` on the `sites` row.
  - Limit `WS_FILE_CHECKS_DAY` 100 (bucket `wfcheck:<day>`).
  - `GET /sites` and `GET /sites/:id` return `filesCheck: { checks, checkedAt } | null` and `verified: boolean`.
- **Public dashboard:**
  - **Table:** `dashboard_tokens(id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, site_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, UNIQUE(workspace_id, site_id))`.
  - **Token:** 32 random bytes in base64url (43 chars, `^[A-Za-z0-9_-]{43}$`). It's shown in the link only when created; creating again replaces it.
  - **Owner routes:** `POST /sites/:id/dashboard` returns `{ ok, url }`, and `DELETE /sites/:id/dashboard` returns `{ ok }`. Both need a verified site (403 `not_verified`). `GET /sites/:id` returns `dashboard: { on: boolean, createdAt } | null`.
  - **Public route:** `GET /public/dashboards/:token` (no workspace) returns `{ ok: true, site: { name, origin, description }, health: { checks, checkedAt, verified, listed }, generatedAt }`.
    - When the site's verification is no longer `verified`, it returns `{ ok: true, paused: true }`.
    - An unknown token is 404 `not_found`.
    - Limit `IP_DASHBOARD_READS_DAY` 600 per IP.
    - It sends `Cache-Control: public, max-age=60`.
  - **The page** `/d/[token]` is server-rendered, with the header "<site> on W3GENT · public dashboard" and the Health card's content. Paused, it shows "This dashboard is paused." It uses CSP scope "page", has no workspace cookie, and is `noindex`.
  - **Activity:** `dashboard.created` and `dashboard.revoked`, each with `{ origin }`.
  - Removing a site, or forgetting the workspace, deletes its tokens.
- **Landing page `/`:**
  - the primary button becomes "Add your site" → `/app`;
  - the secondary becomes "See a live dashboard" → `NEXT_PUBLIC_DEMO_DASHBOARD`, hidden when it's unset;
  - nothing else on the landing page changes.
- **What must not break:**
  - MVP §6 on W3GENT itself (the runtime UI, BYOK settings and public files);
  - push alert URLs (`/app/watches/<id>/event/<eid>`);
  - `/embed/*`, `/report/*`, `/index.json`, `/index.agents.json`;
  - the bridge;
  - every Plan 1–7b e2e spec, updated only for moved selectors and routes.

## Review Focus

1. **A watcher or judge who only tried a watch.** VoltParts is in their workspace but not verified, so `/app` opens Watches, not VoltParts as "Your site". Tested in Task 2 (routing unit) and Task 6 (e2e).
2. **The drawer after the visitor has chatted.** Closing and reopening it, or navigating to another page, keeps the conversation, and the runtime boots once: one `boot` call. Tested in Task 2 (e2e in Task 6).
3. **An old bookmark or a link inside an old push alert or report.** `/app/sites/<id>`, `/app/capabilities#shares`, `/app/list` and `/app/activity` all land on the right new place. Alert links are untouched. Tested in Task 6.
4. **A site whose files fail the server check, or a site W3GENT can't reach.** The Health card shows the failing count and the first fix, never a spinner forever. On a timeout it says "Couldn't check right now" with Retry, and stores nothing. Tested in Task 1 (Worker) and Task 3 (UI).
5. **A phone-width screen.** The nav, the switcher, the tab row, the bottom bar and the drawer sheet are all usable at 375 px with no horizontal page scroll, and the Ask sheet closes with Esc and with its close button. Tested in Task 6.

---

### Task 0: Mockups, approved by the owner before code

**Files:** Create `docs/mockups/o1/index.html`: self-contained, inline CSS and JS, using the brand from `web/src/app/globals.css`, with fake data clearly labelled "Mockup".

- [ ] **Step 1:** Build clickable screens:
  - onboarding;
  - a verified site's Overview (with the four cards as O2 will have them, labelled "O2" where they're not in O1);
  - an unverified site's Overview with the inline stepper;
  - Health with collapsible sections;
  - Actions & kit;
  - the switcher open;
  - the Ask drawer open;
  - a 375 px phone frame of Overview;
  - the Inbox (O2).
- [ ] **Step 2:** Publish it as a private Artifact and send the owner the link. Wait for approval or changes. Fold the owner's changes into this plan's Global Constraints before Task 1.
- [ ] **Step 3: Commit** `docs: O1 mockups`.

### Task 1: Worker — server file checks, verified on the list, dashboard tokens

**Files:**
- Create: `worker/migrations/0012_owner_workspace.sql`, `worker/src/dashboards.js`, `worker/tests/owner-workspace.test.mjs`.
  - The migration: `ALTER TABLE sites ADD COLUMN files_check TEXT; ALTER TABLE sites ADD COLUMN files_checked_at TEXT;` plus the `dashboard_tokens` table.
- Modify:
  - `worker/src/sites.js`: `toSite` adds `filesCheck` and `verified`; add the file-check route; site removal deletes dashboard tokens;
  - `worker/src/index.js`: the public route goes before the workspace check;
  - forgetting the workspace deletes its tokens;
  - `worker/wrangler.toml`: vars `WS_FILE_CHECKS_DAY = "100"` and `IP_DASHBOARD_READS_DAY = "600"`;
  - `web/src/server/backend.js`: `POST sites/<id>/file-check` (slow), `POST|DELETE sites/<id>/dashboard`, `GET public/dashboards/<43>` (public);
  - `web/tests/backend.test.mjs`.

**Interfaces:**
- Consumes: `checkSiteFiles` (`site-check.js`), `loopback` (`capabilities.js`), `hit`/`utcDay`, `recordActivity`, `verificationFor` (`trust.js`), `listingFor`, `baseOf`.
- **Produces:**
  - the shapes in Global Constraints ("Server file checks", "Public dashboard");
  - `dashboardRoute(db, ws, request, path, now, env) → Response | null`;
  - `publicDashboardRoute(db, request, path, env, now) → Response | null`.

- [ ] **Step 1: Write the failing tests:**
  - `a file check stores the checks on the site and returns them on GET /sites and GET /sites/:id`;
  - `file checks are limited per workspace per day`;
  - `an unreachable site stores nothing and answers the fetch reason`;
  - `the site list says which sites this workspace verified`;
  - `a dashboard needs a verified site; creating twice replaces the token; revoke ends it`;
  - `the public dashboard answers health only, never workspace ids or the token hash`;
  - `a dashboard pauses when the verification fails`;
  - `an unknown token is not_found and reads are limited per IP`;
  - `removing the site or forgetting the workspace deletes its tokens`.
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd worker && npm test` and `cd web && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): server file checks per site, verified on the list, public dashboard tokens`.

### Task 2: Web — the shell, the switcher, the drawer, routing and redirects

**Files:**
- Create:
  - `web/src/components/shell/AppShell.tsx` (top bar, nav, bottom bar);
  - `SiteSwitcher.tsx`;
  - `AskDrawer.tsx`;
  - `useSites.ts`: loads `/api/sites`, exposes `{ sites, yours, following, lastSite, setLastSite, reload }`;
  - `web/src/lib/app/front-door.js` (+ `.d.ts`): `frontDoor({ sites, lastSiteId, hasWatches }) → { kind: "site" | "watches" | "onboarding", siteId? }`;
  - `web/tests/front-door.test.mjs`;
  - `web/src/components/app/Skeleton.tsx`;
  - `web/src/components/app/HelpLink.tsx`;
  - the client redirect pages, replacing the old ones: `web/src/app/app/capabilities/page.tsx`, `list/page.tsx`, `activity/page.tsx`.
- Modify:
  - `web/src/app/app/layout.tsx`: uses AppShell, and `AgentPanel` moves into AskDrawer;
  - `web/src/app/app/page.tsx`: becomes the front door; it renders onboarding (Task 3) for `kind: "onboarding"`;
  - `web/src/components/app/AppNav.tsx`: replaced by AppShell's nav, keeping the unread badge logic;
  - `web/src/lib/agentic/start-watch.js` and `web/public/sw.js`: unchanged, apart from verifying their links still resolve.

**Interfaces:**
- **Produces:**
  - `frontDoor` as above;
  - `useSites()` as above, where each site is `SiteRef & { verified: boolean; filesCheck }`;
  - `<HelpLink anchor="..." />`;
  - `<Skeleton lines={n} />`;
  - `AskDrawer`'s `open()`, exported through a small context, `useAsk()`, so pages can open it.

- [ ] **Step 1: Write the failing tests:**
  - unit `front-door.test.mjs`: `a verified last site wins`, `a verified site wins over watches`, `watches win over followed sites`, `a stale last id falls through`, `nothing yet is onboarding`;
  - e2e cases, listed here and written in Task 6: the drawer keeps chat across navigation and boots the runtime once, `/` opens it, Esc closes it, and the redirects.
- [ ] **Step 2: Run** `cd web && npm test`. Expected: the new unit tests FAIL.
- [ ] **Step 3: Implement** the shell, the switcher, the drawer, `useSites`, the front door, the client redirect pages, the skeleton and the help link, with the exact copy and behaviour in Global Constraints.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit` and `npx eslint src e2e scripts`. Expected: pass, clean.
- [ ] **Step 5: Commit** `feat(web): one app shell with a site switcher, the Ask drawer and a front door`.

### Task 3: Web — the site area (Overview, Health, Actions & kit) and onboarding

**Files:**
- Create:
  - `web/src/app/app/s/[siteId]/layout.tsx`, wrapping a `SiteProvider` with a section tab row and setting `w3g_last_site`;
  - `web/src/app/app/s/[siteId]/page.tsx` (Overview), `actions/page.tsx`, `health/page.tsx`;
  - `web/src/components/site/SiteProvider.tsx`: loads the detail, capabilities, packages and the NANDA flag, as the old page does, and exposes `{ detail, caps, packages, nanda, load, loadCaps, ask, dialog }`;
  - `HealthCard.tsx`, `VerifyStepper.tsx`, `LiveTestSection.tsx`, `SavedTests.tsx`, `FilesSection.tsx`, `RemoveSite.tsx`: the old page's sections, moved and unchanged in behaviour;
  - `web/src/components/onboarding/Onboarding.tsx`: today's List page flow, ending in `router.push`.
- Modify:
  - `TrustCard.tsx`: split into a summary, used in the Overview header, and the full card, used in Health;
  - `ListingPanel.tsx`: an `id="listing"` anchor;
  - Docs: anchors for each HelpLink.
  - `web/next.config.*`: `redirects()` for `/app/sites` and `/app/sites/:id`. They land in this task, with the new area, so no commit leaves a dead route.
  - Delete `web/src/app/app/sites/page.tsx` and `web/src/app/app/sites/[id]/page.tsx` after their contents have moved.

**What goes where:**
- **Overview:**
  - header: name, description, TrustCard summary;
  - the Health card;
  - unverified: the verify card with `VerifyStepper`;
  - verified: "Since your last visit".
- **Health**, as collapsible sections in this order. A section with a failure is open, and the first failure sits on top.
  - `#checks`: the server file checks plus the readiness fixes;
  - `#verify`: `VerifyStepper`;
  - `#listing`: `ListingPanel`;
  - `#package`: the TrustCard package line and a `PackageCheck` prefilled with the site;
  - `#network`: agents list, `SiteGraph`, `LiveTestSection` with the limits line, the model dialog and `TestTrace`, `ConformanceReport`, `SavedTests` with report sharing;
  - `#files`: network URL, read time, hashes, declaration status, `ConnectionPanel`, and "Re-read files". That runs `importSite` with `useChangeReview`, as Discover's re-import does, so the owner sees what changed since the last read;
  - `#dashboard` (Task 5);
  - `RemoveSite` at the foot.
- **Actions & kit:**
  - `CapabilityList`;
  - "Your shares" (this workspace's shares of this site, moved from Capabilities, with the anchor `#shares`);
  - `SiteSharesPanel` when verified.
  - No kit section in O1.

- [ ] **Step 1: Write the failing e2e tests** (in Task 6's specs, listed here):
  - `onboarding: a pasted fixture address imports and lands on its Overview with "of 9 file checks pass" within 30 s`;
  - `an unverified Overview shows the verify card, and verifying inline flips the switcher's group`;
  - `Health opens failing sections first`;
  - `every section of the old site page is reachable in the new area`: the live test runs, sharing a report works, connections work, removing a site works.
- [ ] **Step 2: Run** the specs. Expected: FAIL.
- [ ] **Step 3: Implement**, moving code without changing behaviour; only layout and copy change, as given.
- [ ] **Step 4: Run** the specs, `npm test`, `npx tsc --noEmit` and the lint. Expected: pass, clean.
- [ ] **Step 5: Commit** `feat(web): the site area — overview, health and actions — and onboarding`.

### Task 4: Web — Explore, Watches and Settings in the new shell

**Files:**
- Modify:
  - `web/src/app/app/discover/page.tsx`, `compare/page.tsx`, `docs/page.tsx`, `watches/page.tsx`: one intro line plus a HelpLink each, skeletons, the empty-state next steps;
  - Discover's "Add" opens the site's Overview after import, not the old site page;
  - `web/src/app/app/settings/page.tsx`: gains `#workspace` (the old Overview's workspace facts and counts), `#activity` (the old Activity page, with its verify and export), and `#public-files` (W3GENT's own public agent files list).
- Test: the existing Plan 1–7b e2e specs.

- [ ] **Step 1:** Update the existing e2e specs for moved routes and selectors only. Keep every assertion's meaning, and list each change in the ledger.
- [ ] **Step 2: Run** `cd web && npm run e2e`. Expected: FAIL where pages haven't moved yet.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run e2e`. Expected: every Plan 1–7b spec passes.
- [ ] **Step 5: Commit** `feat(web): explore, watches and settings in the new shell`.

### Task 5: Public dashboard page, the Health toggle and the landing page

**Files:**
- Create: `web/src/app/d/[token]/page.tsx` and `web/src/components/site/DashboardToggle.tsx`. The toggle lives in the Health `#dashboard` section, verified sites only, with copy "Public dashboard: anyone with the link sees this site's health. Off by default." and the buttons "Turn on" / "Make a new link" / "Turn off".
- Modify:
  - `web/src/app/page.tsx`: the buttons in Global Constraints;
  - `web/middleware.ts` or the CSP config: `/d/*` uses scope "page" with `noindex`;
  - `web/.env.example`: `NEXT_PUBLIC_DEMO_DASHBOARD`.
- Test: `web/e2e/dashboard.spec.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `a verified owner turns the dashboard on, the link shows health with no workspace data, and turning it off makes it 404`;
  - `the landing page shows "See a live dashboard" only when configured`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them plus the lint and tsc. Expected: pass.
- [ ] **Step 5: Commit** `feat(web): public dashboard link and the landing page's new buttons`.

### Task 6: Whole-structure e2e, mobile and the MVP checks

**Files:** Create `web/e2e/workspace-shell.spec.ts` and `web/e2e/mobile.spec.ts`.

- [ ] **Step 1: Write the tests:**
  - `front door: verified site, watches only, followed only, nothing` (four cases with fresh contexts);
  - `the switcher groups sites and a followed site offers Verify`;
  - `the drawer keeps the chat after navigating, boots the runtime once, opens with / and closes with Esc` (count `boot` calls with an `addInitScript` spy on `/runtime/index.js`'s export);
  - `old routes redirect: /app/sites/<id>, /app/capabilities#shares, /app/list, /app/activity`;
  - `an alert link from a push payload still opens the alert`;
  - mobile at 375×812: `no horizontal page scroll on Overview, Health, Watches and Discover`, `the bottom bar and the Explore sheet work`, `Ask opens as a full-screen sheet and closes`.
  - The existing MVP §6 checks on W3GENT itself pass, unchanged.
- [ ] **Step 2: Run** `cd web && npm run e2e`. Expected: all pass.
- [ ] **Step 3: Commit** `test(web): the owner workspace shell, routing, redirects and mobile`.

### Task 7: Review, deploy and evidence

**Files:** Create `docs/evidence/plan-o1/` (README, ledger, smoke, screenshots at desktop and 375 px). Modify `docs/TESTING_GUIDE.md` (the new structure) and PRIORITIES (tick O1 with evidence).

- [ ] **Step 1:** Run every suite:
  - `cd worker && npm test`;
  - `cd web && npm test && npm run e2e`;
  - `cd provider-sites && npm test`;
  - tsc and the lint.
- [ ] **Step 2:** A fresh opus review of the whole branch with this plan's Review Focus. Fix what it finds; deferred minors go into PRIORITIES.
- [ ] **Step 3: Deploy:**
  1. `wrangler d1 migrations apply w3gent --remote` (0012);
  2. the Worker;
  3. W3GENT web.

  Smoke before and after each step.
- [ ] **Step 4: Production, in the built-in browser:**
  - **Onboarding.** Add VoltParts in a fresh workspace and time it to Overview.
  - **Verify VoltParts.** Publish the code at `provider-sites/voltparts/public/.well-known/w3gent-verify.txt` and redeploy that site only.
  - **The dashboard.** Turn on VoltParts' public dashboard, then set `NEXT_PUBLIC_DEMO_DASHBOARD` on Vercel and redeploy web.
  - **The judge path.** Check it from `/` to the live dashboard, timed.
  - **Old links.** Check that every old route redirects and that an old alert link opens.
  - Take desktop and phone-width screenshots.
- [ ] **Step 5:** Write the evidence README and commit `chore: deploy the owner workspace structure and record production evidence`. Then the user approves push, PR and merge.
