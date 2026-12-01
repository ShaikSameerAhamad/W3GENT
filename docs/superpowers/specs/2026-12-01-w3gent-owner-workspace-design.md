# W3GENT owner workspace: one product around the site (design, 1 Dec 2026)

Amends `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.5 (the app). Read it alongside that design; everything there still holds unless this document changes it. It supersedes the UI parts of `docs/superpowers/plans/2026-12-01-w3gent-d1-owner-inbox-receipts.md`. The Worker and provider parts of that plan are kept and re-sequenced, as described in "Delivery" below.

## 1. Intent

W3GENT is a SaaS product for the owners of agentic websites. Today it feels like a checklist:
- **ten flat tabs**, one per plan in the order the plans were built;
- **a paragraph of explanation** at the top of each page;
- **an agent panel** that takes a third of every screen;
- **empty states** that send you to another tab.

The owner said: "im building saas product not some checklist".

**Who it's for, in order (owner, 1 Dec):**
1. **Owners of sites that are already agentic.** Before January these are the hackathon entrants (51 listed sites).
2. **Hackathon judges.** They need to understand it in about 60 seconds.
3. **People who watch things.** They mostly arrive from an owner's site: Mendwell's offer, a watch button, a share link.
- Owners of ordinary, non-agentic websites come later (Track P).

**Why owners come back (owner, 1 Dec):** "see who's waiting and who called their site.. analytics etc."

**The aha moment:** paste your site's address, and within 30 seconds see your site the way the agentic web sees it, with at least one real number and the one step that gets you more.

## 2. Goals, non-goals, anti-goals

**Goals**
- One structure built around the site.
  - **The owner picks a site.** Everything about it is on that site's page: overview, who's waiting, who called, actions and the kit, health.
  - **The personal area is small:** inbox, watches, receipts.
  - **Explore is secondary.**
- **Owner analytics** that each lead to an action:
  - who's waiting (D1 item 1);
  - who called, and which actions;
  - outcomes and conversions (an alert that led to a receipt);
  - where traffic came from;
  - health.
- **The Export kit**, built from the actions a site already shares:
  - SKILL.md;
  - a WebMCP snippet;
  - an MCP starter;
  - `w3gent.json`;
  - the call hook.
- **The call hook.** One small file in the site's bridge reports each call to W3GENT. This is the only way W3GENT can see calls that don't pass through it.
- **Owner alerts** through the push that already exists: more people waiting, a new calling site, a check that started failing.
- **The watcher area from D1:** an installable inbox, watches and the receipts wallet. Plus Drift Guard and evidence in each receipt, proposed on 1 Dec and included unless the owner objects.
- **A public dashboard link.** Off by default; the owner turns it on for a site. It gives judges and new owners real numbers to look at.
- **Measurement built in**, with no third-party analytics.

**Non-goals (now)**
- Agentifying ordinary websites: URL to agent, OpenAPI, or form extraction. That is Track P, under the 20 Nov decision in `assets/docs/W3GENT/09_FUTURE_SCOPE_CLIENT_AGENTIFICATION.md`.
- Signed `agent.pkg` export: the owner would need their own signing key.
- Email: there is no sending domain yet.
- Paid tiers, billing and accounts. "No logins till post-hackathon" still holds: the workspace is the browser.
- A new visual brand.

**Anti-goals (a failure even if it works)**
- **Vanity numbers.** A card that shows a number with no next step.
- **Numbers that mislead.** For example "4 callers" when W3GENT can see only its own traffic, without saying so.
- **Anything that reveals a person.** The D1 privacy floor (groups under 3 are hidden) applies to every owner number.
- **A kit that claims what it can't do.** For example, an MCP "server" that doesn't run, or WebMCP sold as working in every browser.
- **Losing what the hackathon checks.** W3GENT's own agent, its runtime UI and its key settings must stay one click away on every page (MVP §6, Stage One).
- **Breaking existing links:** push alert URLs, share and embed links, report links, `index.json`, the bridge.

## 3. Constraints

- **The stack doesn't change:** Next.js 15 on Vercel, the Cloudflare Worker with D1 (free plan: 50 subrequests and about 10 ms of CPU per request), and the pinned runtime. No new dependencies.
- **Brand:** charcoal `#0a0d11`, vermilion, ivory and the mono accents in `web/src/app/globals.css`.
- **Privacy:**
  - **Groups.** `DEMAND_MIN_GROUP = 3` applies to every count an owner sees that comes from watchers.
  - **Hook reports** carry only the calling origin, action name, effect, outcome and a duration bucket. No arguments, chat text or personal data.
  - **Stored as daily totals.** Call reports are not kept one row per call.
- **Honesty about data sources.** Every analytics number says where it comes from: "through W3GENT" or "reported by your site's hook".
  - Hook reports can be faked by anyone who reads the public file, like any browser analytics. They are labelled, rate-limited, and accepted only from the site's own origin.
- **Deadline 11 Jan 2027.** This work, D1, the remaining differentiators (3, 4, 5, 7) and Plan 8 must all fit before it.

## 4. Approaches considered

- **A. Group today's tabs** into owner, personal and tool sections. Cheap, but the product still feels like a checklist. Rejected.
- **B. Build the app around the site, with a small personal area (chosen by the owner, 1 Dec).** The structure matches how owners think ("my site"). Analytics, the kit and health sit together, and the watcher's area stays simple.
- **C. Two separate apps** for owners and watchers. That splits one browser workspace into two cookies and doubles the shell, with no gain for users. Rejected.

## 5. The structure

```
W3GENT  [ VoltParts ▾ ]                                   [ Ask W3GENT ]
────────────────────────────────────────────────────────────────────────
YOUR SITE   Overview · Waiting · Callers · Actions & kit · Health
YOU         Inbox · Watches · Receipts
EXPLORE     Discover · Compare · Docs                     Settings
```

**Routes (decided):**
- the site area is `/app/s/[siteId]`, with `/waiting`, `/callers`, `/actions` and `/health`;
- the personal area is `/app/inbox`, `/app/watches` (existing, including alert pages) and `/app/receipts`;
- Explore is `/app/discover`, `/app/compare` and `/app/docs`;
- `/app/settings` keeps its place.

**Old routes stay** as permanent redirects:
- `/app/sites` → `/app`;
- `/app/sites/[id]` → `/app/s/[id]`;
- `/app/capabilities` → the current site's `/actions`, or `/app` when there is no site;
- `/app/list` → the current site's `/health#listing`;
- `/app/activity` → `/app/settings#activity`.

Alert, share, embed and report URLs are unchanged.

**`/app` is the front door:**
The workspace's sites split into two groups. "Your sites" are the ones this workspace verified. "Following" is every other site it added: added to watch, to test, or to compare. Adding a site to watch never makes it "yours".

`/app` routes in this order:
1. **A verified site exists:** the last opened verified site's Overview. The last opened site is remembered in `localStorage`, `w3g_last_site`.
2. **Watches or receipts exist:** the Inbox. This is how watchers and judges who tried a watch land in the right place.
3. **Any followed site:** the last opened one's public view.
4. **Nothing yet:** onboarding (below).

**The site switcher** has two groups, "Your sites" (verified, with a check mark) and "Following" (public view, each with "Is this yours? Verify"). At its foot: "+ Add a site". The YOUR SITE section's label follows the open site: "YOUR SITE" for a verified one, "SITE" for a followed one.

**Ask W3GENT** becomes a drawer: from the right on desktop, a full-screen sheet on mobile.
- It opens from a button that's on every page, and from the keyboard shortcut `/`.
- It holds today's AgentPanel unchanged: Chat, Agent activity and AI model settings.

**Page rules:**
- at most one line of intro, with a "?" link to the matching Docs section;
- loading shows a skeleton of the page, never "Loading your workspace…";
- every empty state names the single next step.

**Mobile:**
- the menu becomes a bar with the site switcher, a horizontally scrolling row of site tabs, and a bottom bar with Inbox, Watches, Receipts and Ask;
- the D1 installable app opens on `/app`, which routes as above.

**Landing page `/`:** the main buttons become "Add your site" (`/app`) and "See a live dashboard" (VoltParts' public dashboard, §9). The rest of the landing page is unchanged.

## 6. Onboarding (no site, nothing yet)

One screen, with no menu noise:
- **Heading:** "See your agentic site the way the web sees it".
- **One field:** "Your site's address or network URL", with the button "Add site".
- **Below it:** "Here to watch something? Open your inbox" (`/app/inbox`), and "See a live dashboard" (the public VoltParts link).

After **Add site**:
- the existing import runs, with a consent card naming the origin;
- then the site's Overview opens and shows the public view straight away: health, actions, listing state;
- verification is offered inline (§8).

The aha number for an unverified site comes from server checks only, ready in seconds:
- the Worker's file checks (`site-check.js`), plus declaration validity: "<n> of <m> file checks pass";
- the number of actions other sites can call: "<k> actions other sites can call";
- whether it's in W3GENT's open index.

The full MVP §6 live test still runs in the browser, from Health ("Run the full test"), because it needs the visitor's model and up to 90 seconds. A partner count from the index is dropped: the index doesn't store partner relationships, and building it would need a new crawler.

## 7. The site area

### 7.1 Overview

Four cards, each with a source line and a next step:

| Card | Number | Source line | Next step when the number is weak or empty |
|---|---|---|---|
| Waiting | workspaces watching, plus how many joined today | "Through W3GENT" | "Add a watch button" (Actions & kit) |
| Callers (7 days) | distinct calling sites and total calls | "Through W3GENT", or "Through W3GENT and your hook" | "Add the call hook to see every caller" |
| Alert → receipt (30 days) | receipts ÷ alerts on this site's items | "Through W3GENT" | "Declare a follow-up action" (Health, declaration) |
| Health | file checks passed of total (server), last live test result if any, verified or not, listed or not | "Checked <time>" | the first failing check |

- **Under the cards**, a "Since your last visit" list: new callers, waiting milestones, failed checks, files that changed. It's capped at 5.
- **Unverified sites** show only Health, plus a card "Verify to see who's waiting and who calls you" with the verify step inline.
- **A brand-new verified site with zero traffic** shows the cards with "—" and the next steps. Below them goes a link: "See what this looks like with traffic", which opens VoltParts' public dashboard. Never fake numbers on the owner's own page.

### 7.2 Waiting

D1 Task 1/2's demand answer, rendered per item:
- watching;
- joined today;
- conditions;
- where watches were started.

It keeps D1's privacy floor and exact copy. The demand key controls (D1) live here under "Show this in your own admin".

### 7.3 Callers

**One table**, built from daily totals for the last 30 days. Columns: calling site, actions, calls, confirmed / cancelled / unknown for writes, and last seen (to the day). Each row says where it came from: "through W3GENT" or "hook".

**Sources:**

1. **Through W3GENT** (no setup): share link and embed runs of the site's read actions, and write outcomes from shares and alerts. These are counted daily from O2's deploy, and the page shows "Counting since <date>". Watch starts and alerts aren't calls (§16.4).
2. **Reported by the site's hook** (§10.5): calls to the site's shared bridge actions, by calling origin.

**Display rules:**
- caller groups under 3 calls in the period are folded into "Other sites";
- totals are always shown.

**Empty state:** "No calls yet. Calls through W3GENT show here; add the call hook to see calls from every site." with the button "Get the call hook".

### 7.4 Actions & kit

- **Actions.** Today's capability list for this site, plus the share and embed controls (moved from Capabilities).
- **Kit.** The Export kit (§10).
- **Watch button.** A short `<w3gent-watch>` snippet for each watchable item. It uses Plan 7's start_watch window, extends `community/embed/` and is documented in Docs. Its full build, the button's styles and options, belongs to differentiator item 5. This page links to it once that ships; until then it shows nothing.

### 7.5 Health

These sections move here from their current pages, unchanged:
- the conformance report and test traces;
- verification, with its inline steps;
- listing in the open index (from List your site);
- the agent package check;
- drift: file changes since the last read (`ChangeReview`);
- the declaration (`w3gent.json`) and its validation.

Each section is collapsible. Failing ones are open, and the first failure sits at the top.

## 8. Verification inline

Today's flow, presented as one stepper inside Health and on the unverified Overview card:
1. "Publish this file", with the code and a copy button.
2. "Check".
3. "Verified".

Failures keep today's reasons.

## 9. Public dashboard link

- **Turning it on.** An owner turns on "Public dashboard" for a verified site. It is off by default.
- **The page.** `GET /d/<token>` (Next page, read-only, no workspace) shows Overview's four cards plus the Waiting and Callers tables, with the same privacy floor. The header says "<site> on W3GENT · public dashboard".
- **The token.** 32 random bytes in base64url; it can be revoked and replaced. When the site's verification fails, the page shows "This dashboard is paused."
- **VoltParts' public dashboard** is the "live dashboard" linked from the landing page and from onboarding. VoltParts is our own provider site, so its numbers are real.

## 10. The Export kit

**Who it's for:** an owner who wants the site usable by more agents than the open agentic web runtime: personal and coding agents (SKILL.md), browser agents (WebMCP) and MCP clients (MCP starter), plus W3GENT watches and reuse (`w3gent.json`), and W3GENT analytics (the hook).

**Where it comes from:** the actions W3GENT already read from the site's bridge, as capability records (name, description, effect, input schema, caller origins), plus the network file and the current declaration.

**Who gets what:**
- anyone can preview the kit for any site they added;
- the call hook needs a verified site, because it carries the site's report key.

**How it's delivered:**
- **Generated in the browser:** each file is shown with Copy, and there's "Download kit (.zip)". It is a stored zip; W3GENT already has a stored-zip reader and test helpers.
- **Versioned:** every file carries a header naming W3GENT, the kit version `w3gent-kit-v1`, the date, and the network file's hash, so owners can tell when to regenerate. Drift (Health) says "Your actions changed since you made the kit" when that hash no longer matches.

### 10.1 SKILL.md

An Agent Skill (frontmatter `name`, `description`) for personal and coding agents. It contains:
- what the site does (the network's description);
- the network URL and how to call the site through the open agentic web runtime;
- a table of actions: name, effect, inputs (from the schema), who may call (caller origins);
- the rules:
  - writes and irreversible actions open the site's own window, and the visitor confirms there;
  - never send personal data unless the action asks for it;
  - report only what the site returns.

It ships with `references/actions.json`, the exact schemas.

### 10.2 WebMCP snippet

This follows upstream's optional WebMCP step (`cognizant-ai-labs/agentic-web` PR #107, head `53a1df74c505`, open as of 1 Dec).
- **It registers the site's own actions** from its `site-actions.js`, the ones its assistant uses, with WebMCP. It does not register the bridge actions, which belong to partner sites; that is PR #107's rule.
- **What the kit provides:**
  - the template as PR #107 has it, credited and under Apache-2.0;
  - the two install lines for `site.js`;
  - a note on Chrome's origin trial;
  - the plain truth: "Only Chromium browsers have WebMCP today, behind a trial or a flag. Your site works as before everywhere else."
- **When PR #107 merges or changes** before the build, use the merged version. If it's closed, keep the template at the pinned head, with credit.

### 10.3 MCP starter

A Cloudflare Worker project template (`mcp-server/`) that speaks MCP over Streamable HTTP, for owners who can run a Worker.
- **Tools.** One tool per shared read action, with name, description and input schema filled in. Each tool's body is a clearly marked `// TODO: call your API` stub, because W3GENT can't see which endpoint a bridge action calls.
- **Writes and irreversible actions** become tools that return the site's own page link with "Confirm this on <site>". They never act.
- **README.** Includes `wrangler deploy`, how to fill the stubs, and how to point `agent-mcp.json` at it.
- **It is a starter, and the copy says so:** "A starting point: fill in each tool's call to your API, then deploy."

### 10.4 `w3gent.json`

The W3GENT declaration (design §7.7 and §7.8 formats):
- **Reuse.** Each action's reuse is pre-filled from its effect: reads become `read`, writes and irreversible actions become `none`. The owner can change each one.
- **Embed origins** start empty.
- **A watch block** is offered for a read action when the owner gives a feed URL. W3GENT fetches it live (the existing SSRF guard and 256 KB cap), shows the item key and the numeric fields it found, and the owner picks them.
- **Validation.** The output is validated with the community schema before it can be copied.

### 10.5 The call hook

`bridge/w3gent-calls.js`, plus one line in the site's `bridge-actions.js`, `wrapActions(registry)`:
- **What it does.** It wraps each registered bridge action's `execute`. After each call it sends `navigator.sendBeacon` (falling back to `fetch` with `keepalive`) to `https://w3gent.vercel.app/api/public/calls`.
- **Batching.** The hook counts calls in memory and sends one report per page session: at most once every 60 s, and on `pagehide`. A report is `{ key, calls: [{ caller, action, effect, outcome: "ok" | "refused" | "error", ms_bucket, n }] }`, with at most 50 entries; `caller` is `context.callerOrigin`. It never sends arguments or results.
- **Where reports may come from.** The site's report key (`w3rk_` + 32 bytes base64url) is public, because it's in a public file, and it is bound to the site's origin. W3GENT accepts a report only when the request's `Origin` header equals that origin.
- **Limits, sized to D1's free tier (100k rows written per day for the whole product).**
  - `HOOK_BATCHES_DAY` 500 per site per day, counted in one `rate_limits` row; there is no per-IP row, to save writes.
  - A global `HOOK_ROWS_DAY` 20000, also one row, caps all hook writes across sites, so the hook can never starve watches or push.
  - Over either limit, reports are dropped silently and the Callers page says "Some calls weren't counted today". The bridge never waits for W3GENT and never fails because of it.
  - Reports go through W3GENT's Vercel proxy like every other route (one function call per batch).
  - No new Cloudflare bindings.
- **Storage.** Reports become daily totals per (site origin, day, caller origin, action, outcome), and are kept 90 days.
- **Key lifecycle.** The key is made when the owner first generates the kit for a verified site, and can be replaced. A replaced key stops counting.
- **Our own sites.** VoltParts and Mendwell install the hook themselves, so the demo has real callers.

## 11. Owner alerts

The owner's own workspace push subscriptions, already built, are used for owner alerts. A daily cron pass, plus the existing every-minute pass for checks, sends at most one owner push per site per day, bundling everything new:
- an item crossed a waiting milestone of 3, 10, 25, 50 or 100;
- a calling site was seen for the first time;
- a health check that passed now fails;
- the site's files changed.

**Copy:** title "<site> on W3GENT"; body, for example, "3 more people waiting on BAT-1 · a new site called you". Clicking opens the site's Overview. Owners turn this off per site under Settings, Notifications.

## 12. The watcher area

D1's plan, unchanged in substance:
- the Inbox (alerts, waiting alerts, receipts);
- the installable app (manifest, icons, offline page, service worker);
- Watches;
- the receipts wallet with provider check links.

Added on 1 Dec:
- **Drift Guard.** When a watch starts, W3GENT saves the hashes of the provider's manifest, network file and declaration. On the alert page, the recheck compares them. If any changed, it shows `ChangeReview`'s list under "<n> things changed on this site since you set this watch". The owner has to tick "I've reviewed these changes" before the provider's window can open.
- **Evidence in each receipt:** the observed value, revision, source time and declaration hash at the moment the visitor confirmed. They are stored on the attempt and included in the receipt export.

## 13. Measurement

Daily totals in a Worker table `product_stats(day, metric, value)`, written by the routes that already see each event. They're read with `wrangler d1 execute` by the owner; there's no public route.
- `workspaces_new`, `sites_added`, `sites_verified`;
- `first_number_ms`: the median time from site added to the first Overview with a real number;
- `kit_generated`, `kit_downloaded`;
- `hook_first_report`: sites whose hook reported for the first time;
- `public_dashboards_on`;
- `owner_return_7d`: verified-owner workspaces seen again within 7 days of the last visit.

**Success by 11 Jan:**
- at least 3 external entrants verified with a non-empty Overview;
- at least 1 external hook installed;
- the judge path from `/` to a live dashboard takes under 60 seconds.

**What we listen for:** what entrants say in outreach replies, which card they mention first, and what they ask for that isn't there.

## 14. Delivery

Three plans, in order. Each is run Native and goes through the usual ledger, review, deploy and evidence steps.

1. **O1: the new structure.**
   - the shell, the site area, onboarding, the drawer, mobile and redirects;
   - moving today's pages into Overview (Health card only), Actions & kit (actions and shares) and Health;
   - the public dashboard link, which shows Health only until O2;
   - the landing page buttons.
   - No new analytics.
2. **O2: owner analytics and the watcher area.** D1's Worker and provider tasks (demand, receipts, check links, the inbox, the installable app), built into the new structure, plus:
   - the Callers sources through W3GENT;
   - the Overview cards;
   - owner alerts;
   - Drift Guard and receipt evidence;
   - measurement.
3. **O3: the Export kit and the call hook.** The kit's five parts, the hook's Worker route and totals, the Callers "hook" source, and hooks on VoltParts and Mendwell.

D1's plan file is kept for its Worker and provider tasks. O2's plan references them and replaces its UI tasks.

## 15. Left to the builder

- Component structure, the skeleton designs, and the exact Tailwind classes within the brand.
- The drawer's animation; it has to respect reduced motion.
- How the stored zip is written in the browser, as long as it adds no dependency.
- Query shapes for daily totals, within the free-plan CPU budget.
- The exact source-line copy, where §7 doesn't give it, in the same plain tone.

## 16. Calls settled after the builder check (1 Dec)

These override anything above that disagrees.

1. **"Your site" means verified.** The switcher's two groups and `/app`'s routing order are in §5.
2. **Where today's site page parts go:**
   - **Overview header:** TrustCard's summary (verified or not, listed or not).
   - **Health, in a "Network" section:** SiteGraph (agents, partners, tools; declared vs tested), the live test runner with its preflight and model-fit dialog, and test traces.
   - **Health, "Files":** ConnectionPanel, provenance, the network viewer and its export.
   - The old workspace Overview's "needs attention" becomes "Since your last visit".
   - Nothing is dropped.
   - The runtime UI (chat, agent activity, AI model settings) is the Ask drawer, one click away on every page.
3. **Hook volume:** batched reports and two-row limits (§10.5).
4. **What a "call" is:** one run of one of the site's actions by a caller.
   - **Through W3GENT, the calls are:**
     - share link and embed runs of the site's read actions;
     - write outcomes from shares and alerts.
     - They are counted in a new daily table from the day O2 deploys. Callers shows "Counting since <date>".
   - **Not calls:** watch starts, `start_watch` requests and alerts fired. They appear in Waiting (started from) and in the Alert → receipt card.
   - **When both see the same call:** for caller `w3gent.vercel.app`, if the hook reported anything that day, the hook's number is shown and W3GENT's own count only splits it into "share link" and "embed" as detail. Otherwise W3GENT's count is shown. Every other caller comes only from the hook.
5. **The aha number** is server checks only (§6). The daily cron re-runs file checks for every verified site, not only listed ones, by extending the listings recheck's rotation within the subrequest budget. That makes "a check that started failing" and "files changed" alerts possible.
6. **No partner count** (§6).
7. **Several workspaces verifying the same site:**
   - report keys, demand keys, dashboard tokens and owner alerts are per verified workspace;
   - analytics data is per site, shared by every workspace that verified it;
   - any valid report key for that site counts, so replacing one owner's key never stops another's hook.
8. **Sites not at the root of their origin** (31 of the 56 listed URLs are on a sub-path, such as `user.github.io/project`):
   - Callers, the hook, the public dashboard, owner alerts and the kit work for them, keyed by the verified base. The hook's `Origin` check uses the base's origin, and the key binds the base.
   - Waiting stays root-only for now, with the copy "Who's waiting is shown for sites at the root of their origin, because watch feeds are declared per origin." Watches store an origin, not a base.

