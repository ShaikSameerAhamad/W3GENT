# W3GENT O2: owner analytics and the watcher area Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give a verified owner real numbers about their site, and give a watcher one place for what their agents found.
- **For the owner:** Who's waiting, Callers through W3GENT as daily totals, the Overview analytics tiles with "Since your last visit", owner push alerts, and a daily file recheck of every verified site. The public dashboard shows the same cards and tables.
- **For the watcher:** an installable W3GENT with an offline page, one Inbox, the receipts wallet with provider check links, Drift Guard on the alert page, and evidence in each receipt.
- **For the product owner:** `product_stats` measurement and an ops console behind Cloudflare Access.

**Architecture:**
- **The API Worker** (`w3gent-api`) gains five small modules:
  - `demand.js`: who's waiting, demand keys and the public demand route (D1 plan Task 1);
  - `receipts.js`: the wallet, provider check links and the export (D1 Task 5);
  - `inbox.js`: alerts, waiting alerts and receipts in one read (D1 Task 7);
  - `calls.js`: daily call totals through W3GENT, the owner analytics answer used by Overview, Waiting, Callers and the public dashboard;
  - `owner-pass.js`: an hourly pass (minute 47 of the every-minute cron) that rechecks verified sites' files, records site events (a check that started failing, files that changed, waiting milestones, a new calling site) and sends at most one owner push per site per day;
  - plus `stats.js` for `product_stats`.
  - Migration `0013_owner_analytics.sql` holds every new table and column.
- **A second Worker, `w3gent-ops`**, built from the same `worker/` folder (`wrangler.ops.toml`, `src/ops.js`), bound to the same D1. Cloudflare Access protects its whole `workers.dev` address, and the Worker checks Access's signed token on every request itself. Keeping it apart means Access can never block W3GENT's own proxy calls to `w3gent-api`.
- **The providers** (VoltParts, Mendwell) get the receipt check link and a "Who's waiting on W3GENT" admin panel (D1 Tasks 3 and 4, unchanged).
- **The web app** gets:
  - the new nav items (Who's waiting, Callers, Inbox, Receipts);
  - the pages `/app/s/[siteId]/waiting`, `/app/s/[siteId]/callers`, `/app/inbox`, `/app/receipts`;
  - the analytics Overview, the analytics public dashboard;
  - Drift Guard on the alert page;
  - per-site owner alerts in Settings;
  - the manifest, icons, the offline page and the service worker's narrow cache (D1 Task 8).

**Tech Stack:** As O1. Next.js 15, Tailwind v4, the Cloudflare Worker and D1, the pinned runtime. No new dependencies. Icons are rendered once with the Playwright that's already a dev dependency, and committed.

**Spec:**
- `docs/superpowers/specs/2026-12-01-w3gent-owner-workspace-design.md`: §5 (nav, front door rule 2 becomes the Inbox, mobile), §7.1 (Overview), §7.2 (Waiting), §7.3 (Callers, through W3GENT only), §9 (public dashboard with analytics), §11 (owner alerts), §12 (watcher area, Drift Guard, receipt evidence), §13 (measurement), §16 (settled calls 4, 5, 7, 8);
- `docs/superpowers/plans/2026-12-01-w3gent-d1-owner-inbox-receipts.md`: its Global Constraints and its Worker and provider Tasks 1, 3, 4, 5 and 7 are part of this plan (cited below as "D1 Task n"); its UI Tasks 2, 6 and 8 are replaced by this plan's web tasks, built into the O1 shell;
- PRIORITIES "Owner workspace → O2", including the ops console;
- the approved look: `docs/mockups/o1/` (Main: tiles, "Calls by site" chart, "Who's waiting", "Who called"; Inbox).

## Global Constraints

- **Everything in D1's Global Constraints holds** (privacy floor `DEMAND_MIN_GROUP = 3`, demand keys, the public demand route, the receipt check link and provider token, receipt check limits, the inbox waiting rule, the installable app, exact copy), with these changes:
  - the branch is `feat/w3gent-owner-analytics`, cut from `main` at `3f8a676`;
  - the migration is `worker/migrations/0013_owner_analytics.sql` (O1 took 0012);
  - D1's `sites/[id]/page.tsx` and `AppNav.tsx` no longer exist: its panels go into the O1 site area and shell, as the tasks below say.
- **Commits** are authored as `shaiksameer5861@gmail.com` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. The user approves push and merge.
- **The O1 look holds** (O1 plan "The approved look"): dark panels, hairlines, 18 px panels, Inter, vermilion for primary and active, green only for healthy, motion only in answer to an action. Charts use the validated palette `#e8592c, #2f8fdc, #c4861c, #8f68e8`, then grey `#5f6570` for "Other sites". **Real data only:** no number is invented anywhere; an empty metric shows "—" and its next step.
- **Nav** (exact labels and order):
  - "Your site" / "Site": Overview · Who's waiting · Callers · Actions & kit · Health;
  - "You": Inbox (the unread badge `data-testid="nav-unread"` moves here from Watches) · Watches · Receipts;
  - "Explore": Discover; the foot keeps Ask W3GENT, Help & docs, Settings.
  - **Phone tab bar:** Overview · Callers · Inbox · More (as the approved Main mockup). More holds Who's waiting, Actions & kit, Health, Watches, Receipts, Discover, Compare sites, Help & docs, Settings. With no site open, Overview and Callers become Inbox's neighbours Watches and Receipts.
- **Front door:** rule 2 becomes "watches **or receipts** exist → `/app/inbox`" (design §5).
- **What a call is** (design §16.4), through W3GENT, counted from O2's deploy:
  - a share link or embed run of a read action (new embed event `read_ran`);
  - a write outcome (`confirmed`, `cancelled`, `unknown`) from a share link, an embed or an alert.
  - Not calls: watch starts, `start_watch` requests, alerts fired.
  - The caller is `w3gent.vercel.app`; the channel is `link`, `embed` or `alert`.
- **Call totals:** `call_totals(base, day, caller, action_name, channel, outcome, n)`, primary key on all but `n`, one upsert per call, kept 90 days (the owner pass deletes older rows). `base` is the share's `site_base`, or the watch's origin for alerts. `outcome` is `ok` for reads.
- **Owner analytics answer** (one shape for Overview, Waiting, Callers and the public dashboard; `GET /sites/:id/analytics?days=1|7|30`, verified owners only, `not_verified` 403 otherwise):
  ```
  { ok, base, days, countingSince, generatedAt,
    waiting: { watching: n|null, joinedToday: n|null, items: DemandItem[] , hiddenItems, rootOnly: boolean },
    calls: { total, previousTotal, callers: [{ caller, label, source: "w3gent", actions: [{ actionName, calls, confirmed, cancelled, unknown }], calls, lastSeen }], other: { calls, callers }, byDay: [{ day, parts: [{ caller, n }] }] },
    alerts: { alerts: n|null, receipts: n|null },
    events: SiteEvent[] }
  ```
  - `waiting` is D1's demand answer for the site's origin. When the base isn't its origin, `rootOnly: true`, the counts are `null`, and the copy is design §16.8's: "Who's waiting is shown for sites at the root of their origin, because watch feeds are declared per origin."
  - `calls.callers` folds callers with fewer than 3 calls in the period into `other` (design §7.3). `previousTotal` is the same length of period just before.
  - `alerts` covers 30 days whatever `days` is: alerts fired on watches of this origin, across workspaces, and receipts (`confirmed` attempts) from those alerts. A value under 3 is `null`.
  - `events` are the latest 20 site events, newest first (Task 6).
  - `countingSince` is the Worker var `CALLS_COUNTING_SINCE` (set to the deploy date in Task 13).
- **Tiles** (Overview, exact copy; period control "Today · 7 days · 30 days", default 7 days):
  - **Waiting:** the big number is `watching` (people waiting on all named items), the delta line "↑ <joinedToday> today" in green when it's 3 or more; source "Through W3GENT"; empty next step "Add a watch button" → `/actions`.
  - **Calls:** the period's total; delta "↑ <p>% vs last <period>" / "↓ …" (no delta when `previousTotal` is 0); source "Through W3GENT"; empty next step "Share an action" → `/actions#shares`.
  - **Alert → receipt (30 days):** "<pct>%" with the line "<receipts> of <alerts> alerts"; "—" with "Fewer than 3 alerts yet" under the floor; source "Through W3GENT"; empty next step "Declare a follow-up action" → `/health#files`.
  - **Calls by site:** stacked daily bars (7 or 30 bars; "Today" shows one bar per caller) with a legend; keyboard-focusable days with a tooltip "<day> · <n> calls" and one row per caller.
  - **Who's waiting** (top 3 items, "See all") and **Who called** (top 4 callers, "See all"), as the mockup.
  - **Since your last visit:** at most 5 events newer than `localStorage["w3g_seen:<siteId>"]`, which is set when the Overview unmounts. Lines: "BAT-1 reached 10 people waiting", "A new site called you: <host>", "<check title> started failing", "Your site's files changed".
  - A verified site with no data: the tiles show "—", their next steps, and "See what this looks like with traffic" → `NEXT_PUBLIC_DEMO_DASHBOARD` when set (design §7.1).
  - The Health card and the next-move banner stay from O1; an unverified site's Overview is unchanged.
- **Site events:** `site_events(id, base, kind, detail, dedupe, at)` with `UNIQUE(base, kind, dedupe)`; kinds `waiting_milestone {item, actionName, mark}`, `new_caller {caller}`, `check_failing {check}`, `files_changed {}`. Milestones are 3, 10, 25, 50, 100, tracked in `demand_marks(origin, action_name, item, mark)`.
- **Owner alerts** (design §11): one push per (workspace, verified site) per day at most, bundling its site events since `sites.owner_pushed_at`; title "<site> on W3GENT"; body joins up to three phrases with " · ": "<n> more people waiting on <item>", "a new site called you", "<check> started failing", "your site's files changed"; `url` `/app/s/<siteId>`; `tag` `owner-<siteId>`. Off per site with `sites.owner_alerts = 0`, set from Settings → Notifications ("Owner alerts for <site>" switches, verified sites only). The service worker allows `/app/s/<id>` URLs.
- **The owner pass** runs inside the every-minute cron when the UTC minute is 47 (no new trigger), after the watch run, with its own caps: `OWNER_RECHECK_PER_RUN` 6 bases whose server check is older than 20 h (2 subrequests each), then demand marks (D1 only), then owner pushes for at most `OWNER_PUSH_PER_RUN` 3 workspaces. It stores its last run in `ops_state`.
- **Daily file recheck** (design §16.5): every verified base, oldest first, through `checkSiteFiles`; the result is written to every `sites` row with that `network_url`, so every workspace that added the site sees it. A transient failure stores nothing (as O1). `checkSiteFiles` also returns `manifestHash` and `networkHash` (sha256 hex of the text, the same as the browser's `sha256Hex`), stored as `sites.files_hashes`.
- **Drift Guard** (design §12):
  - when a watch starts (app or external), the Worker stores `watches.drift` = `{ networkUrl, manifestHash, networkHash, declarationHash, snapshot, savedAt }`. The two file hashes come from `checkSiteFiles` (2 more subrequests at activation); `declarationHash` is sha256 of the declaration text `fetchDeclaration` read; `snapshot` is the linked site's stored snapshot when its stored hashes equal the fetched ones, else `null`. A failed file read stores `drift: null` and never blocks the watch.
  - the alert page re-reads the same three files in the browser (after the consent the recheck already asks for the provider's origin) and compares. Copy: heading "<n> things changed on this site since you set this watch", the lines from `ChangeReview`'s `changeLine` (snapshot diff) plus "Changed its W3GENT declaration", "Changed its agent manifest", "Changed its network file" for hash changes the diff doesn't explain; the checkbox "I've reviewed these changes". The provider's window can't open until it's ticked. Unreadable files: "W3GENT couldn't compare this site's files right now." with the same checkbox. A watch with `drift: null`: nothing shown.
- **Receipt evidence** (design §12): a watch attempt carries `evidence: { value, revision, sourceTime, declarationHash }` from the recheck and Drift Guard at the moment of confirming. The Worker stores it as JSON on `action_attempts.evidence` (each field a number or string ≤ 100 chars, or null), returns it in `Receipt.evidence`, and the export includes it. Share attempts have `evidence: null`.
- **Measurement** (design §13): `product_stats(day, metric, value)` upserted by the routes that see each event: `workspaces_new`, `sites_added`, `sites_verified`, `public_dashboards_on`, `owner_return_7d`, `receipts_checked`, `inbox_opened`; `first_number_ms` is kept as samples in `product_samples(day, metric, value)` (at most 500 a day) and its median is computed when read. `kit_generated`, `kit_downloaded` and `hook_first_report` are O3's (the kit and hook don't exist yet). Reads are the ops console and `wrangler d1 execute`; there is no public route.
- **Ops console** (PRIORITIES, owner 1 Dec):
  - `w3gent-ops` at `https://w3gent-ops.shaiksameer5861.workers.dev`, never on `w3gent.vercel.app`;
  - every request needs a valid `Cf-Access-Jwt-Assertion`: RS256, signed by a key from `https://<ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs` (cached 1 h in memory), `aud` containing `ACCESS_AUD`, `iss` equal to `https://<ACCESS_TEAM_DOMAIN>`, not expired. With either var unset every request is 403 `ops_not_configured`; with a bad or missing token, 403 `access_required`. POSTs also need `Origin` equal to the console's own origin.
  - **Views** (read-only, server-rendered HTML in the brand, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, CSP `default-src 'none'; style-src 'unsafe-inline'; form-action 'self'`):
    - **Growth:** `product_stats` for the last 30 days, one row per metric, plus the `first_number_ms` median;
    - **System health:** the last watch run and owner pass (`ops_state`), the push queue (unpushed events, oldest age), today's rechecks (listings, verified sites, oldest check age), D1 rows written today against 100,000 (Cloudflare's GraphQL `d1AnalyticsAdaptiveGroups`, with the secret `CF_ANALYTICS_TOKEN` and var `CF_ACCOUNT_ID`; without them the row says "Set CF_ANALYTICS_TOKEN to see D1 writes");
    - **Abuse:** today's top 10 rate-limit rows over their limit, by bucket, with the key cut to 12 chars (keys are keyed hashes or workspace ids); dropped hook reports show "Arrives with the call hook (O3)".
  - **Actions** (each a POST form, recorded in `ops_actions(id, at, actor, action, target)` with the Access email as actor, and listed under "Recent actions"):
    - hide a listing (`listings.status='hidden'`, `ops_hidden_at` set; the daily recheck never re-lists it);
    - pause a site's call hook (`hook_pauses(base, at)`, read by O3's hook route);
    - revoke a public dashboard (by site origin) or a share (by share id).
  - It never shows secrets, push endpoints, workspace secrets, share tokens, args, summaries or anything a person typed.
- **Folded minors** (PRIORITIES), each tested where it lands:
  - D1's Plan 5 folds (share control limit, no-op pause records nothing, write events refused on read shares, `grid-cols-[auto_1fr]`) and Plan 6's `renotify`;
  - Plan 1 M6: `last_seen` is written only when its day changes or it is over an hour old;
  - Plan 1 M4: forgetting an already-deleted workspace clears the cookie;
  - O1: the `sites.js` comment becomes true; Watches gets a skeleton; `MovedTo`'s capabilities fallback is `/app`; Settings' hash scroll survives a non-selector hash; the More sheet closes with Esc and returns focus.

## Review Focus

1. **A small site whose watchers are one or two people.** Overview, Waiting, the public dashboard and the provider admin never name the item or show a number under 3; the Waiting tile shows "—" with "Fewer than 3 people waiting yet". Tested in Task 1 and Task 11.
2. **Two workspaces verify the same site.** Both see the same calls, waiting and events; each has its own demand key and owner alerts, and one turning alerts off doesn't silence the other. Tested in Task 3 and Task 6.
3. **The hourly pass meets a slow or failing site, or more verified sites than one run can check.** It never exceeds its caps, rotates oldest first, stores nothing on a transient failure, and a site that fails one check records one `check_failing` event, not one an hour. Tested in Task 6.
4. **An alert whose provider changed its files after the watch started.** The provider's window stays shut until the visitor ticks the review; an unchanged site shows nothing extra; an unreadable site never silently passes. Tested in Task 12.
5. **The ops console reached without Access, with a forged or expired token, or cross-site.** Every route refuses by default, POSTs from another origin are refused, and no view contains a share token, push endpoint or workspace secret. Tested in Task 7.

---

### Task 0: Branch, decisions and checklist

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md` (new §7.15 after §7.14) and PRIORITIES.

- [ ] **Step 1:** `git checkout -b feat/w3gent-owner-analytics` from `main`; check `git config user.email` is the 5861 address.
- [ ] **Step 2:** Add "### 7.15 Owner value, inbox, receipts and operations (amendment, 1 Dec)" with D1 Task 0's decisions plus this plan's: what a call is, call totals, site events and owner alerts, the hourly owner pass, Drift Guard, receipt evidence, `product_stats`, and the ops console as a separate Worker behind Access.
- [ ] **Step 3:** Commit `docs: O2 plan and design 7.15 for owner analytics, the watcher area and operations`.

### Task 1: Worker — migration and Who's waiting

D1 Task 1, unchanged in behaviour, with the migration renamed.

**Files:**
- Create: `worker/migrations/0013_owner_analytics.sql`, `worker/src/demand.js`, `worker/tests/demand.test.mjs`.
- Modify: `worker/src/index.js`, `worker/src/sites.js` (remove deletes the key; forget deletes all), `worker/wrangler.toml`, `web/src/server/backend.js` (with `forwardAuth`), `web/tests/backend.test.mjs`, `worker/tests/d1-stub.mjs` if the stub needs the new tables.
- The migration holds every O2 table and column at once (later tasks only use them):
  - D1's: `demand_keys`, index `watches_by_origin`, `action_attempts` columns `verify_url`, `check_result`, `provider_status`, `checked_at`, and `watch_events.dismissed_at`;
  - `action_attempts.evidence TEXT`; `watches.drift TEXT`;
  - `call_totals`, `site_callers(base, caller, first_seen, PRIMARY KEY(base, caller))`, `site_events` (+ index `(base, at)`), `demand_marks`;
  - `sites` columns `owner_alerts INTEGER NOT NULL DEFAULT 1`, `owner_pushed_at TEXT`, `files_hashes TEXT`, `added_at TEXT`;
  - `listings.ops_hidden_at TEXT`; `hook_pauses(base TEXT PRIMARY KEY, at TEXT NOT NULL)`;
  - `product_stats(day, metric, value, PRIMARY KEY(day, metric))`, `product_samples(day, metric, value)`;
  - `ops_state(key TEXT PRIMARY KEY, value TEXT NOT NULL)`, `ops_actions(id, at, actor, action, target)`.

**Interfaces:** Produces D1 Task 1's `DEMAND_MIN_GROUP`, `demandFor(db, origin, nowIso)`, `demandRoute`, `publicDemandRoute`, the exact demand answer and reasons.

- [ ] **Step 1:** Write D1 Task 1's eleven failing tests in `demand.test.mjs`, plus `the migration applies on top of 0012 in the D1 stub`.
- [ ] **Step 2:** Run `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement the migration, `demand.js`, the routes, the cleanup, the proxy routes and `forwardAuth`.
- [ ] **Step 4:** Run `cd worker && npm test` and `cd web && npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(worker): who's waiting — anonymous demand counts for verified owners, with a demand key for their own admin`.

### Task 2: Worker — receipts wallet, check links and receipt evidence

D1 Task 5, plus evidence.

**Files:** Create `worker/src/receipts.js`, `worker/tests/receipts.test.mjs`. Modify `worker/src/shares.js`, `worker/src/activity.js` (`chainHead`), `worker/src/index.js`, `web/src/server/backend.js`.

**Interfaces:**
- Produces D1 Task 5's `Receipt` with one more field, `evidence: { value, revision, sourceTime, declarationHash } | null`, and its routes, `checkReceipt`, `toReceipt`, `chainHead`.
- `POST /action-attempts` accepts optional `verifyUrl` (D1 rule) and, for `watchEventId` attempts only, optional `evidence` (the Global Constraints rule; anything else is 400 `invalid_attempt`).

- [ ] **Step 1:** Write D1 Task 5's failing tests, plus:
  - `a watch attempt stores its evidence and the receipt and export return it`;
  - `evidence on a share attempt, or with an object field or a 101-char string, is invalid_attempt`.
- [ ] **Step 2:** Run `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement `receipts.js`, the attempt changes, the routes and D1's folded Plan 5 minors.
- [ ] **Step 4:** Run `cd worker && npm test` and `cd web && npm test`. Expected: all pass, every earlier test unchanged.
- [ ] **Step 5:** Commit `feat(worker): receipts wallet — provider check links, evidence, checks and export in the activity chain`.

### Task 3: Worker — calls through W3GENT and the owner analytics answer

**Files:** Create `worker/src/calls.js`, `worker/tests/calls.test.mjs`. Modify `worker/src/shares.js` (embed events and attempts count calls), `worker/src/dashboards.js` (the public answer adds analytics), `worker/src/index.js`, `worker/wrangler.toml` (`CALLS_COUNTING_SINCE`), `web/src/server/backend.js` (`GET sites/<id>/analytics`).

**Interfaces:**
- Consumes: Task 1's `demandFor`, `DEMAND_MIN_GROUP`; the `site_verifications` row.
- Produces:
  - `countCall(db, { base, caller, actionName, channel, outcome }, nowIso) → Promise<void>`: one upsert into `call_totals`, then `INSERT OR IGNORE` into `site_callers`; a first insert records a `new_caller` site event (Task 6's `recordSiteEvent`, which this task creates in `calls.js` and Task 6 reuses);
  - `recordSiteEvent(db, base, kind, detail, dedupe, nowIso) → Promise<boolean>` (true when new);
  - `ownerAnalytics(db, site, { days, nowIso, env }) → AnalyticsAnswer` (the exact shape in Global Constraints);
  - `analyticsRoute(db, ws, request, path, now, env) → Response | null` for `GET /sites/:id/analytics?days=`;
  - `embedEventRoute` accepts `read_ran` (read shares only) and a `via: "embed" | "link"` field (default `embed`); the full-page share's write attempts count with channel `link`, alert attempts with `alert`; only `confirmed`, `cancelled`, `unknown` and `read_ran` count.
  - `GET /public/dashboards/:token` adds `analytics` (the same answer with `days: 7`) while the dashboard is active.

- [ ] **Step 1: Write the failing tests:**
  - `an embed read run counts one ok call for the share's base, caller w3gent.vercel.app, channel embed`;
  - `write outcomes count from embeds, share links and alerts; failed attempts and watch starts don't`;
  - `read_ran on a write share is invalid_event`;
  - `analytics needs a verified site and answers the exact shape`;
  - `callers under 3 calls fold into other, totals always include them`;
  - `previousTotal covers the same length just before; byDay has one entry per day`;
  - `alerts and receipts are 30 days, across workspaces, null under 3`;
  - `a sub-path site answers rootOnly with null waiting counts`;
  - `two workspaces that verified the same base see the same numbers`;
  - `the first call from a caller records one new_caller event`;
  - `the public dashboard carries the analytics and never workspace ids, share tokens or watch ids` (assert on the JSON text).
- [ ] **Step 2:** Run `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement. Use one grouped query per answer part over `call_totals` (by base and day range) and `watch_events` joined to `watches` by origin.
- [ ] **Step 4:** Run `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(worker): calls through W3GENT as daily totals, and one owner analytics answer`.

### Task 4: Worker — inbox, Drift Guard storage and measurement

**Files:** Create `worker/src/inbox.js`, `worker/src/stats.js`, `worker/tests/inbox.test.mjs`, `worker/tests/stats.test.mjs`. Modify `worker/src/watches.js` (drift at activation; `toWatch` exposes `drift` on the single-watch and event routes only), `worker/src/site-check.js` (hashes), `worker/src/declaration.js` (`fetchDeclaration` returns `sha256` when it read a file), `worker/src/workspace.js` (M6, `owner_return_7d`), `worker/src/sites.js` (`added_at`, `sites_added`, `first_number_ms`), `worker/src/trust.js` (`sites_verified`), `worker/src/dashboards.js` (`public_dashboards_on`), `worker/src/index.js` (`workspaces_new`), `web/src/server/backend.js` (`GET inbox`, `POST inbox/dismiss`), `web/src/server/backend.js` forget-cookie fix (M4) and its test.

**Interfaces:**
- Produces D1 Task 7's inbox routes and shapes (unchanged; `inbox_opened` counts each `GET /inbox`).
- `bump(db, day, metric, by = 1)`, `sample(db, day, metric, value)` in `stats.js`; `readStats(db, sinceDay) → { day, metric, value }[]`, `median(db, metric, sinceDay) → number | null`.
- `Watch.drift` = the Global Constraints shape or `null`.

- [ ] **Step 1: Write the failing tests:**
  - D1 Task 7's six inbox tests;
  - `a watch stores the provider's file and declaration hashes at activation, and the linked site's snapshot when the hashes match`;
  - `a watch whose provider's files can't be read starts with drift null`;
  - `drift is on the single watch and the alert, not in the list`;
  - `checkSiteFiles returns sha256 hashes of the manifest and network text`;
  - `product_stats counts new workspaces, added and verified sites, dashboards on, and inbox opens`;
  - `first_number_ms samples the time from a new site to its first stored file check, once`;
  - `last_seen is written only when its day changes or it is over an hour old`;
  - `owner_return_7d counts a verified owner seen again within 7 days, once a day`;
  - web: `forgetting an already-deleted workspace clears the cookie`.
- [ ] **Step 2:** Run `cd worker && npm test` and `cd web && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run both suites. Expected: all pass.
- [ ] **Step 5:** Commit `feat(worker): one inbox, drift fingerprints when a watch starts, and product measurement`.

### Task 5: Providers — the receipt check link and who's waiting in their admin

D1 Tasks 3 and 4, unchanged, as one task (both change the same backend Worker and both sites).

- [ ] **Step 1:** Write D1 Task 3's and Task 4's failing tests.
- [ ] **Step 2:** Run `cd provider-sites && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement both, as D1 says.
- [ ] **Step 4:** Run `cd provider-sites && npm test`, then `node scripts/build-local.mjs voltparts` and `node scripts/build-local.mjs mendwell`. Expected: pass, both build.
- [ ] **Step 5:** Commit `feat(providers): a public receipt check link, and who's waiting on W3GENT in the owner's admin`.

### Task 6: Worker — the hourly owner pass, site events and owner alerts

**Files:** Create `worker/src/owner-pass.js`, `worker/tests/owner-pass.test.mjs`. Modify `worker/src/index.js` (`scheduled`: minute 47), `worker/src/listings.js` (never re-list an `ops_hidden_at` row), `worker/src/sites.js` (`PATCH /sites/:id/owner-alerts { on: boolean }`, verified only; the comment fix), `worker/src/push.js` (export what the pass needs), `worker/wrangler.toml` (`OWNER_RECHECK_PER_RUN = "6"`, `OWNER_PUSH_PER_RUN = "3"`), `web/src/server/backend.js`, `web/public/sw.js` is Task 9's.

**Interfaces:**
- Consumes: `checkSiteFiles`, `demandFor`, `recordSiteEvent`, `sendToWorkspace`, `subscriptionsFor`, `pushReady`.
- Produces:
  - `runOwnerPass(db, env, nowIso, { fetchImpl }) → { rechecked, events, pushed, stoppedAt? }`;
  - `recheckVerifiedSites(db, env, nowIso, { limit })`, `markDemand(db, nowIso)`, `sendOwnerAlerts(db, env, nowIso, { limit })`, each exported for tests;
  - `ownerAlertBody(siteName, events) → { title, body, url, tag }` (exact copy in Global Constraints);
  - `GET /sites` and `GET /sites/:id` return `ownerAlerts: boolean` for verified sites.
  - `ops_state` keys `watch_run` and `owner_pass`, each `{ at, ...summary }` (the watch run writes its own at the end of `runWatches`).

- [ ] **Step 1: Write the failing tests:**
  - `the pass rechecks at most N verified bases, oldest first, and writes every sites row of that network`;
  - `a transient failure stores nothing and the next pass retries it`;
  - `a check that passed and now fails records one check_failing event per check per day`;
  - `changed file hashes record one files_changed event per new pair of hashes`;
  - `crossing 3, 10 and 25 records one milestone each; staying above records nothing`;
  - `items under 3 never make a milestone`;
  - `one push per workspace and site per day, bundling every new event`, asserting the exact title and body;
  - `owner alerts off for one workspace still alert the other workspace that verified the same site`;
  - `an unverified workspace gets no owner push`;
  - `call totals older than 90 days are deleted by the pass`;
  - `the scheduled handler runs the pass only at minute 47`;
  - `an ops-hidden listing is never re-listed by the daily recheck`.
- [ ] **Step 2:** Run `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(worker): an hourly owner pass — daily file rechecks for verified sites, site events and owner alerts`.

### Task 7: Worker — the ops console behind Cloudflare Access

**Files:** Create `worker/wrangler.ops.toml` (name `w3gent-ops`, main `src/ops.js`, the same D1 binding, vars `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `CF_ACCOUNT_ID`, no cron), `worker/src/ops.js`, `worker/src/ops-access.js`, `worker/src/ops-views.js`, `worker/tests/ops.test.mjs`. Modify `worker/package.json` (`deploy:ops` script).

**Interfaces:**
- Produces:
  - `verifyAccessJwt(token, { teamDomain, aud, nowMs, fetchImpl }) → { ok: true, email } | { ok: false, reason }`;
  - the routes `GET /` (all three views), `POST /actions/hide-listing { listingId }`, `POST /actions/pause-hook { base }`, `POST /actions/revoke-dashboard { origin }`, `POST /actions/revoke-share { shareId }`; each POST redirects 303 to `/` with a one-line result.

- [ ] **Step 1: Write the failing tests** (sign test tokens with a generated RSA key served as fake certs):
  - `with no Access settings every route is 403 ops_not_configured`;
  - `a missing, expired, wrong-audience, wrong-issuer or wrongly signed token is 403 access_required`;
  - `a valid token shows growth, system health and abuse`;
  - `a POST from another origin is refused`;
  - `hide a listing, pause a hook, revoke a dashboard and revoke a share each act and are recorded with the Access email`;
  - `no view contains a share token, push endpoint, workspace secret hash, share args or attempt summaries` (seed them and assert on the HTML);
  - `D1 writes say how to enable them without CF_ANALYTICS_TOKEN, and show rows written against 100,000 with it` (fake GraphQL).
- [ ] **Step 2:** Run `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5:** Commit `feat(ops): an owner-only ops console behind Cloudflare Access, with three recorded actions`.

### Task 8: Web — nav, front door, installable app, offline page and the Inbox

D1 Task 8, built into the O1 shell.

**Files:**
- Create: `web/src/app/manifest.ts`, `web/public/offline.html`, `web/scripts/make-icons.mjs` and the PNGs it writes, `web/src/app/app/inbox/page.tsx`, `web/src/components/shell/InstallSupport.tsx`, `web/e2e/inbox.spec.ts`.
- Modify:
  - `web/src/components/shell/AppShell.tsx`: the nav and phone tab bar in Global Constraints; the badge reads `/api/inbox`; the More sheet's Esc and focus (folded minor);
  - `web/src/components/shell/icons.tsx`: icons for Who's waiting, Callers, Inbox, Receipts;
  - `web/src/lib/app/front-door.js` (+ `.d.ts`, `tests/front-door.test.mjs`): `hasReceipts`, rule 2 → `{ kind: "inbox" }`;
  - `web/src/app/app/page.tsx`, `web/src/components/shell/MovedTo.tsx` (fallback `/app`);
  - `web/src/lib/app/commands.js`: the new pages in the palette;
  - `web/public/sw.js` and `web/tests/sw.test.mjs`: D1's cache, fallback and `renotify`, plus `/app/inbox`, `/app/receipts` and `/app/s/<id>` URLs;
  - `web/src/app/layout.tsx`: theme colour and Apple web app;
  - `worker/src/watch-run.js`: `tag: "watch-<id>"`.
- The Inbox follows the approved Inbox mockup: "Waiting for you" cards with the alert's condition, "Checked again" and "Site files" rows filled only once the alert page has run (otherwise omitted), "Review" and "Not now"; "Earlier" rows for alerts and receipts; a side column with "Your watches" (from `/api/watches`, top 3, "Manage") and "Receipts this month" (count, "Open receipts"); the segmented filter "All · Alerts · Receipts"; "Install on your phone" only when installable. D1's copy is exact.

- [ ] **Step 1: Write the failing tests:** D1 Task 8's unit and e2e tests, plus:
  - unit: `watches or receipts send the front door to the inbox`;
  - unit: `owner alert URLs /app/s/<id> are allowed`;
  - e2e: `the sidebar lists Who's waiting, Callers, Inbox and Receipts in order, and the badge is on Inbox`;
  - e2e (375 px): `the tab bar is Overview, Callers, Inbox, More, and More closes with Esc`.
- [ ] **Step 2:** Run `cd web && npm test` and `npx playwright test -c e2e/playwright.config.ts inbox`. Expected: FAIL.
- [ ] **Step 3:** Implement. Run `node scripts/make-icons.mjs` once and commit the PNGs.
- [ ] **Step 4:** Run the web unit tests, the inbox, watches, workspace-shell and mobile specs, `npx tsc --noEmit` and `npx eslint src e2e scripts`. Expected: pass, clean.
- [ ] **Step 5:** Commit `feat(web): installable W3GENT with an offline page and one inbox, in the new nav`.

### Task 9: Web — the Receipts page and check links passed through

D1 Task 6, built into the shell, with evidence.

**Files:** Create `web/src/app/app/receipts/page.tsx`, `web/src/components/app/ReceiptCard.tsx`, `web/e2e/receipts.spec.ts`. Modify `web/src/lib/agentic/embed-run.js` (+ `.d.ts`, `tests/embed-run.test.mjs`), `web/src/components/embed/EmbedView.tsx` (`verifyUrl`, `read_ran` and `via` events, the grid class), `web/src/components/app/WatchEventAct.tsx` (`verifyUrl`), `web/e2e/fixture-sites.mjs` (D1's `shop` check route), Docs `#receipts`.

- [ ] **Step 1:** Write D1 Task 6's failing tests, plus e2e `a receipt from an alert shows its evidence: the value, revision, source time and declaration hash` and unit `the embed reports read_ran with via link on a full page and embed in a frame`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Evidence shows as one quiet line per receipt: "Seen at confirm: <field> <value> · revision <revision> · source time <time> · declaration <first 12 hex>".
- [ ] **Step 4:** Run `npm test`, the spec, `npx tsc --noEmit` and the lint. Expected: pass, clean.
- [ ] **Step 5:** Commit `feat(web): receipts wallet page with provider check links and evidence`.

### Task 10: Web — Who's waiting and Callers pages

**Files:** Create `web/src/app/app/s/[siteId]/waiting/page.tsx`, `web/src/app/app/s/[siteId]/callers/page.tsx`, `web/src/components/site/DemandPanel.tsx`, `web/src/components/site/CallersTable.tsx`, `web/src/components/site/useAnalytics.ts`, `web/e2e/owner.spec.ts`. Modify `web/src/components/site/SiteProvider.tsx` only if the analytics load belongs there, Docs (`#whos-waiting`, `#callers`).

**Interfaces:**
- `useAnalytics(siteId, days) → { data: AnalyticsAnswer | null, error: string | null, reload }`.
- `DemandPanel` renders D1 Task 2's copy exactly (rows, conditions, started from, both empty states, the root-only line, the demand key section).
- `CallersTable` (design §7.3): columns Calling site · Actions · Calls · Confirmed / cancelled / unknown · Last seen; the source "through W3GENT" per row; "Other sites" row; "Counting since <date>"; empty state "No calls yet. Calls through W3GENT show here; add the call hook to see calls from every site." The "Get the call hook" button arrives with O3: until then the line ends at "show here." (Ruling: no button to a kit that doesn't exist.)
- Both pages: unverified sites show O1's verify card instead (the design's "Verify to see who's waiting and who calls you").

- [ ] **Step 1: Write the failing e2e tests:**
  - D1 Task 2's `a verified owner sees who's waiting, and the key is shown once` on `/waiting`;
  - `Callers counts an embed read run and a confirmed write through W3GENT, and folds a caller under 3 into Other sites`;
  - `a followed site's Waiting and Callers show the verify card`.
- [ ] **Step 2:** Run `npx playwright test -c e2e/playwright.config.ts owner`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the spec, `npx tsc --noEmit` and the lint. Expected: pass, clean.
- [ ] **Step 5:** Commit `feat(web): who's waiting and callers for a verified site`.

### Task 11: Web — the analytics Overview and the public dashboard

**Files:** Create `web/src/components/site/AnalyticsTiles.tsx`, `web/src/components/site/CallsChart.tsx`, `web/src/components/site/SinceLastVisit.tsx`, `web/src/lib/app/analytics.js` (+ `.d.ts`, `tests/analytics.test.mjs`). Modify `web/src/app/app/s/[siteId]/page.tsx`, `web/src/components/site/OverviewParts.tsx` (the verified Overview's "What other sites can call" moves to Actions & kit; the Health card stays), `web/src/app/d/[token]/page.tsx`, `web/src/server/dashboard.js`, `web/e2e/dashboard.spec.ts`.

**Interfaces:**
- `analytics.js` (pure, unit-tested): `tileValues(answer) → { waiting, calls, conversion }` with display strings and next steps; `deltaLine(total, previous, days) → string | null`; `chartSeries(answer, palette) → { days: [{ label, parts: [{ caller, color, n }], total }], legend }` (at most 4 colours, the rest "Other sites" in grey); `sinceLines(events, seenAt) → string[]` (at most 5).
- The public dashboard (design §9): the header "<site> on W3GENT · public dashboard", the three tiles, Health, the Who's waiting and Who called tables; paused and 404 unchanged.

- [ ] **Step 1: Write the failing tests:**
  - unit: `tiles show — and the next step with no data, fewer than 3 under the floor, and the conversion only from 3 alerts`; `the delta line is up, down or absent`; `the chart keeps four callers and folds the rest`; `since lines are newest first, at most 5, and only after the last visit`;
  - e2e: `a verified site's Overview shows the tiles with real counts after an embed run`, `the period control changes the Calls tile`, `the chart's day is reachable by keyboard and shows its tooltip`;
  - e2e (dashboard): `the public dashboard shows the tiles and tables with no workspace data`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement, following the approved Main mockup's layout (banner, tiles row, chart beside the two lists, Health below) and stacking to one column under 760 px.
- [ ] **Step 4:** Run `npm test`, the specs, tsc and the lint. Expected: pass, clean.
- [ ] **Step 5:** Commit `feat(web): the analytics overview and the public dashboard's numbers`.

### Task 12: Web — Drift Guard, evidence on confirm, owner alert settings and Docs

**Files:** Create `web/src/lib/agentic/drift.js` (+ `.d.ts`, `tests/drift.test.mjs`). Modify `web/src/components/app/WatchEventAct.tsx`, `web/src/lib/agentic/watch-act.js` (`recheck` also returns `revision`), `web/src/components/app/watch.ts` (the `drift` type), `web/src/app/app/settings/page.tsx` (owner alerts per site; the hash fix), `web/src/app/app/watches/page.tsx` (skeleton), Docs (`#drift-guard`, `#owner-alerts`), `web/e2e/watches.spec.ts`.

**Interfaces:**
- `driftCheck(watch, { ask, fetchImpl, runtime }) → { status: "none" } | { status: "same", declarationHash } | { status: "changed", lines: string[], declarationHash } | { status: "unavailable" }`. It uses `inspectSite` for the manifest, network and snapshot, `sha256Hex` for the declaration, and `diffSnapshots` + `changeLine` for the lines.
- `WatchEventAct` sends `evidence` with the attempt: the recheck's value, revision and source time, and the drift check's declaration hash (null when none).

- [ ] **Step 1: Write the failing tests:**
  - unit: `no drift saved is none`, `same hashes are same`, `a changed network lists the snapshot's changes`, `a changed declaration adds its line`, `unreadable files are unavailable`;
  - e2e: `an alert on a provider whose declaration changed keeps the provider's window shut until the review is ticked` (PUT a new `w3gent.json` on `shop` after the watch starts);
  - e2e: `an unchanged provider shows no review and the window opens as before`;
  - e2e: `owner alerts for a verified site can be turned off and back on in Settings`;
  - e2e: `Settings with a hash that isn't a selector loads`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test`, the watches spec, tsc and the lint. Expected: pass, clean.
- [ ] **Step 5:** Commit `feat(web): Drift Guard on alerts, evidence on confirm, and owner alert settings`.

### Task 13: Whole-branch checks, review, deploy and evidence

**Files:** Create `docs/evidence/plan-o2/` (README, ledger, smoke output, screenshots at desktop and 375 px). Modify `docs/TESTING_GUIDE.md` (Who's waiting, Callers, Inbox and install, Receipts, Drift Guard, owner alerts, ops console), PRIORITIES (tick O2 and D1 items 1, 2, 6 and the folded minors, citing `docs/evidence/plan-o2`), `web/scripts/smoke-live.mjs` (manifest, offline page, analytics route refuses without a workspace, `/api/public/demand` refuses a wrong key), `provider-sites/scripts/smoke-live.mjs` (receipts/check answers `ok: false` for a made-up reference).

- [ ] **Step 1:** Run every suite: `cd worker && npm test`; `cd web && npm test && npm run e2e`; `cd provider-sites && npm test`; tsc; the lint over `src e2e scripts`. Everything must pass.
- [ ] **Step 2:** A fresh opus review of the whole branch with this plan's Review Focus and D1's. Fix what it finds; deferred minors go into PRIORITIES.
- [ ] **Step 3: Deploy, in order, smoking before and after each step:**
  1. `wrangler d1 migrations apply w3gent --remote` (0013);
  2. `w3gent-api` with `CALLS_COUNTING_SINCE` set to the deploy date;
  3. `w3gent-ops` (`npx wrangler deploy -c wrangler.ops.toml`);
  4. the provider backend Workers with `SITE_ORIGIN`;
  5. the VoltParts and Mendwell sites (preview, then promote);
  6. W3GENT web.
- [ ] **Step 4: Production checks** in the built-in browser:
  - VoltParts' Overview shows real tiles; Waiting and Callers render; the public dashboard shows the numbers;
  - create a VoltParts demand key and set it as `W3GENT_DEMAND_KEY` on `w3gent-voltparts-api` (through the scratchpad, deleted afterwards); the public route refuses a wrong key;
  - the manifest, installability (no errors) and the offline page;
  - a watch on VoltParts, an alert, Drift Guard silent on unchanged files, a reservation, the receipt checked valid with its evidence;
  - Cloudflare Access on `w3gent-ops`: in the Cloudflare dashboard, turn on Access for its `workers.dev` address with the owner's email as the only allowed identity, set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`, redeploy, and check that a request without Access is refused. If the dashboard needs the owner's sign-in or a Zero Trust plan choice, that step is owner-run.
- [ ] **Step 5: Owner-run checks** (pending in the ledger until confirmed): the VoltParts admin panel's counts; install on an Android phone and receive a real push; signing in to the ops console with their Access identity; `CF_ANALYTICS_TOKEN` (a read-only Account Analytics token) if they want the D1 writes row.
- [ ] **Step 6:** Write the evidence README with each item mapped to its test or check, and commit `chore: deploy owner analytics and the watcher area and record production evidence`. Then the user approves push, PR and merge.
