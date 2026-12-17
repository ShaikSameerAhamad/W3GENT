# W3GENT priority checklist

The single list of everything agreed but not yet built. **Read this before writing or starting any plan.** An item leaves this list only when its evidence is in `docs/evidence/`. Owner's instruction (24 Nov 2026): build the initiative's priorities first and skip nothing.

Sources: design §7.13 (`specs/2026-11-23-w3gent-design.md`), the roadmap, and the Plan 1 and Plan 2 ledgers.

## Done

- [x] Spec 0.3: a network file on another origin, or a redirect, is read only after consent (commit `4846b13`, live 24 Nov).
- [x] Spec 0.3 / MVP §6: the live test fails as `private_context_leak` if a private field reaches a partner (commit `4846b13`, live 24 Nov).

## Plan 3: Trust (done 24 Nov, evidence `docs/evidence/plan-03`)

- [x] Trust card per site:
  - verified owner, using `/.well-known/w3gent-verify.txt`, checked by a safe server fetch;
  - reads, actions, MCP servers and coded tools;
  - peers it may contact (`allowed_peers`, peer links);
  - private fields it lets cross (allow rules);
  - where its files came from, its hashes, when it was last checked (Tasks 1, 3, 4).
- [x] Re-consent on change: show what changed before a changed site is saved again (Task 2).
- [x] Per-site MVP §6 conformance report with honest "not observable" states (Task 4).
- [x] Shareable, revocable read-only report link (Task 5).
- [x] Model compatibility: read `model_policy` and warn before testing on another model (Tasks 1, 6).
- [x] Show an imported site's A2A Agent Card as its own claim (Task 1). W3GENT doesn't publish its own card until it serves A2A (ruling, design §7.13).

## Plan 4: Open discovery (done 25 Nov, evidence `docs/evidence/plan-04`)

- [x] One open index: official directory + NANDA Index + sites people list.
- [x] Anyone can list a site; it's shown publicly once its owner is verified and W3GENT's checks pass.
- [x] Neutral, published ordering: no paid placement, rules in Docs, "why it's here" on every result, ties random per visitor.
- [x] Open export: public `index.json` (CORS, CC0 data).
- [x] Compare: one question to several sites (each after consent), answers side by side with sources.
- [x] List your business: readiness checklist for a pasted site, then list it.
- [x] Otari as a router choice in AI model settings. Checked 24 Nov: W3GENT's manifest already sets `byok_router: https://api.otari.ai/api/v1`, the runtime panel lists Otari, and api.otari.ai answers CORS `*`. Plan 4 Task 7 adds tests and evidence.
- [x] NANDA: checked 24 Nov. Registering needs a NANDA account and email or DNS TXT proof (`/auth/register`, `/api/v1/orgs`, `/domain-challenge`), which only the owner can do. So: a Docs guide, an "also in NANDA Index" flag from NANDA's public `/api/v1/index`, and an owner action to register W3GENT.

## Plan 5: Reuse (done 25 Nov, evidence `docs/evidence/plan-05`)

- [x] Provider reuse declarations (`/.well-known/w3gent.json`, schema in `community/`), re-read on every share and embed load, fail closed.
- [x] Capability records, share links, embeds with `frame-ancestors`, pause/resume/revoke by the owner or the site's verified owner, counts.
- [x] Writes in the provider's own window, naming the page; unknown outcomes never retried; action attempts in the viewer's own workspace.
- [x] W3GENT in both providers' callers and `allowed_peers`; VoltParts and Mendwell declarations; separate-origin test page `https://w3gent-embed-test.vercel.app`.
- [x] W3GENT's agent lists capabilities and drafts, publishes and revokes shares (confirmed by the user).

## Plan 6: Watches (done 26 Nov, evidence `docs/evidence/plan-06`)

- [x] Watches on a public number a provider declares (a `watch` block on a read in `/.well-known/w3gent.json`, its feed on the provider's own origin), with a typed condition, a cadence and a baseline at activation.
- [x] Durable checks by the Worker's every-minute cron, with backoff and a visible stale state; one event per false→true change, deduped across retries and restarts.
- [x] Web Push (RFC 8291/8292, no third-party service) to every browser the workspace turned on, with every tab closed; subscriptions stored encrypted.
- [x] The alert rechecks in the browser, then the provider's own window confirms; Cancel stores nothing else; a confirmed or unknown outcome locks the alert (enforced by the server).
- [x] W3GENT's agent lists, drafts, activates and pauses watches (activation confirmed by the user). "Agents need not be chatbots" is told on the Watches page and in Docs; the demo video tells it in Plan 8.

## Plan 7: Called by others (done 26 Nov, evidence `docs/evidence/plan-07`)

- [x] W3GENT's bridge shares `list_public_watchable` (every site) and `start_watch` (only the listed callers, a build setting), with a public, SSRF-guarded watchable route.
- [x] `start_watch` runs in W3GENT's own window: names the caller, shows the live draft, offers alerts in this browser, confirm or cancel; refusals and lost answers are shown there; the caller gets only an id and a summary.
- [x] Watches started elsewhere are idempotent, show "Started from <host>", link to the workspace's records when they exist or once the provider's capabilities are read, and are covered by the daily withdrawal check.
- [x] Mendwell calls W3GENT (partner tool, label, instruction, CSP); `check_partner` passes both ways.

## Plan 7b: WebAgentica interop (done 26 Nov, evidence `docs/evidence/plan-07b`)

- [x] Find and verify `agent.pkg` 0.1 (stored ZIP, canonical integrity, Ed25519 publisher signature) from a pasted site or package address, read by W3GENT's server after consent; what it asks for shown with the trust words. Checked on WebAir's real package: verified, signer `sha256:2e53acce…`.
- [x] W3GENT's open index as a WebAgentica signed agent index (`/index.agents.json`, key `/index.agents.pub.pem`, fingerprint `sha256:a14f8986…`), one content per version, entries a reader would refuse left out. Empty until a publicly listed site publishes a package.
- [x] Hash-linked activity with verify and export; an "at most" line before live tests and Compare, checked against the pinned runtime.
- [x] Credits in Docs, README and NOTICE: independent, not official or partnered, runs no packages.

## Later plans (unchanged scope)

- [ ] **Differentiators (agreed 28 Nov, fixed scope: all seven, fully built, none skipped).** From a survey of the 124 sites in Rayo's index, spec §7 and the judging criteria: checking, auditing and ranking sites is saturated (about 25 entrants), while nobody does background or event-driven agents, owner analytics, mobile or receipts across sites. W3GENT's server and database are the advantage. They are built before Plan 8, in plans written one at a time:
  1. **[done] "Who's waiting": demand signals for owners** (built and deployed 3 Dec in O2, PR #11, evidence `docs/evidence/plan-o2`; counts seen live in VoltParts' admin 14 Dec: `docs/evidence/plan-o2/live-checks-2026-12-14.md`). A verified site owner sees, per declared item, how many workspaces watch it, how many joined today and the conditions they use. Counts only, with a minimum group size so no person is identifiable, and no personal data. Shown on the owner's site page and in the provider's own view.
  2. **Installable agent inbox (mobile)** (built and deployed 3 Dec in O2, PR #11, evidence `docs/evidence/plan-o2`; installability and offline page checked live 14 Dec; installing on a real Android phone and receiving a push is still the owner's check). W3GENT as an installable web app (manifest, icons, offline shell), with one inbox where background agents report: alerts, receipts, and items waiting for the person's confirmation. Push already exists; it must work on Android Chrome. Spec §7 "Mobile application integration".
  3. **Event callbacks to the calling site** (done 3 Dec, evidence `docs/evidence/plan-d3`; the full browser path is the owner's check). When a watch that another site started fires, W3GENT sends that site a signed event (Ed25519; no personal data; only if the visitor ticked "also tell <site>" in W3GENT's window), to an endpoint the site declares. The site's own agent follows up. Mendwell implements the receiving side and offers "your part is in, book the repair?". Spec §7 "looping and event-based agent implementations".
  4. **Watches across two sites** (done 3 Dec, evidence `docs/evidence/plan-d4`; a real alert is the owner's check). One alert when conditions on two providers' declared feeds are both true (for example a VoltParts part in stock and a Mendwell slot within 2 days). It offers a two-step plan, each step in that provider's own window, with both receipts kept. Mendwell declares a watchable slots feed.
  5. **A watchable-feed standard, with outreach** (built and deployed 3 Dec, evidence `docs/evidence/plan-d5`; sending the outreach is the owner's). A "make your site watchable" generator and validator (in the app and in `community/`); JSON Feed (jsonfeed.org) accepted as a feed shape; Docs. The owner asks entrants with changing public data to declare feeds (candidates: Deadline Desk, Bounty Desk, Recalled?, Trial Readout, Disruption Ledger, Kasirku, boond).
  6. **[done] Receipts wallet** (built and deployed 3 Dec in O2, PR #11, evidence `docs/evidence/plan-o2`; checked live 14 Dec: alert, reservation VP-FAB3CBCB, provider check "reserved", export: `docs/evidence/plan-o2/live-checks-2026-12-14.md`). Every provider receipt from alerts, embeds, partner calls and two-site plans in one place, re-checked against the provider's own verify link, exportable, and included in the hash-linked activity. It builds on action attempts.
  7. **MCP and A2A interface** (built and deployed 4 Dec, evidence `docs/evidence/plan-d7`; authenticated MCP added with Events: OAuth and API keys, proven live from ChatGPT 12-14 Dec, `docs/evidence/plan-events/live-2026-12-12.md`). W3GENT's MCP server (`agent_mcp` available) with search, site checks and the watchable list, plus `start_watch`, which returns a link to W3GENT's own window for a person to confirm. An A2A Agent Card once a real A2A endpoint serves it. A JSON check API and a README badge (from the Agent Atlas comparison). Spec §7 "A2A discovery and hosted execution" and "Authenticated MCP and hosted bridges".
- [ ] **Owner workspace (agreed 1 Dec; design `docs/superpowers/specs/2026-12-01-w3gent-owner-workspace-design.md`).** W3GENT rebuilt around the site, for owners of already-agentic sites first, judges second and watchers third (owner, 1 Dec: "im building saas product not some checklist"). Three plans, in order, before the remaining differentiators:
  - [x] **O1: the new structure** (done 2 Dec, evidence `docs/evidence/plan-o1`). Covers:
    - the shell, with "Your sites" (verified) and "Following" in the switcher;
    - the site area (Overview, Waiting, Callers, Actions & kit, Health);
    - onboarding, the Ask W3GENT drawer, mobile, and redirects from every old route;
    - today's pages moved in, with nothing dropped;
    - the public dashboard link, showing Health only until O2;
    - the landing page buttons;
    - clickable mockups of Overview and Inbox shown to the owner before any code.
  - [x] **O2: owner analytics and the watcher area** (done 3 Dec, evidence `docs/evidence/plan-o2`; the owner-run checks listed there are still pending; merged 3 Dec, PR #11). D1 plan's Worker and provider tasks (items 1, 2, 6), built into the new structure, plus:
    - Callers through W3GENT, as daily totals;
    - the Overview cards and "Since your last visit";
    - owner push alerts;
    - **Drift Guard**: the provider's file hashes are saved when a watch starts, and re-consent is required on change;
    - **evidence in each receipt**: value, revision, source time and declaration hash;
    - the daily file recheck for every verified site;
    - `product_stats` measurement;
    - **Ops console (Cloudflare Access)** (owner, 1 Dec):
      - on the Worker's own address, never on w3gent.vercel.app;
      - the Worker verifies Cloudflare Access's signed token on every request and refuses by default;
      - read-only views:
        - growth, from `product_stats`;
        - system health: the every-minute pass, the push queue, daily rechecks, and D1 writes against the free limit;
        - abuse: top rate-limited IPs and workspaces, and dropped hook reports;
      - three recorded actions: hide a listing, pause a site's call hook, revoke a public dashboard or share;
      - it never shows secrets, push endpoints or anything a person typed.
  - [x] **O3: the Export kit and the call hook** (owner, 1 Dec: "i want to do this now"; done 3 Dec, evidence `docs/evidence/plan-o3`). Built from a site's existing actions:
    - SKILL.md with `references/actions.json`;
    - a WebMCP snippet following upstream PR #107;
    - an MCP starter Worker;
    - `w3gent.json` with a live feed check;
    - the batched call hook `bridge/w3gent-calls.js`, with free-tier limits;
    - Callers' hook source;
    - hooks installed on VoltParts and Mendwell.
  - Proposed 1 Dec for later differentiator plans, pending the owner's OK:
    - `<w3gent-watch>` button and "test my feed" (approved and done with item 5);
    - Compare → "watch these sites, first match" (with item 4);
    - a one-sentence watch bar (optional).
  - Track P: agentifying ordinary websites (the 20 Nov deferral stands).
- [x] **W3GENT Events (added 4 Dec by the owner; designed and approved 9 Dec: `docs/superpowers/specs/2026-12-09-w3gent-events-design.md`, plan `docs/superpowers/plans/2026-12-09-w3gent-events.md`; built 9 Dec, deployed 11 Dec (#32), tools for chat apps (#36), poll reads at once (#37); proven live 12-14 Dec with ChatGPT (OAuth, list, poll) and a signed webhook delivery of a real admin stock change: `docs/evidence/plan-events/live-2026-12-12.md`).** Owner's choices: real builders, poll plus webhooks, API keys plus OAuth approved by the workspace, only subscribed feeds. Push waits. Serve MCP Events (`io.modelcontextprotocol/events`, SEP-3415, beta) from declared feeds, on the watch engine: `events/list` and `events/poll` without a login; webhook delivery (Standard Webhooks) with API keys; "new item" and "item changed" besides number conditions. It extends watches; it isn't a new engine.
- [x] **SaaS refine (asked by the owner 15 Dec; design approved 15 Dec: `docs/superpowers/specs/2026-12-15-w3gent-saas-refine-design.md`, plan `docs/superpowers/plans/2026-12-15-w3gent-saas-refine.md`; built 15-16 Dec on branch `feat/saas-refine`, not yet merged or deployed; evidence `docs/evidence/plan-refine`).** Every app page rebuilt to the approved mockup with real data only: stable sidebar with My sites, Dashboard with a teaching empty state, Inbox and Receipts, Waits with one address box, Discover categories and tags, Compare with feed rows, Tour, Settings tabs, Docs search, read-only example of VoltParts' public dashboard, and owner-chosen listing categories. Feature map ticked row by row: `docs/mockups/2026-12-15-refine/feature-map.md`. Not built: "also tell <site>" from New wait (the Worker's in-app watch has no callback field). Owner steps at deploy: migration 0021, Worker before web, `NEXT_PUBLIC_EXAMPLE_DASHBOARD`, categories for VoltParts and Mendwell.
- [ ] Plan 8 is stopped (owner, 4 Dec): no Plan 8 work until the owner restarts it. Research comes first (docs/research/). Its items stay listed.
- [ ] Plan 8 Hardening and submission. Includes:
  - propose the `model_policy` format in the spec §7 discussion;
  - add W3GENT to `docs/agentic_websites.md` (the owner sends the PR);
  - Otari feedback for the Devpost form;
  - a published negative test suite with refusal counts for W3GENT's guarantees (consent, feed origin fixed by the provider, locked outcomes, no private fields to partners), as WebAgentica does for its contract;
  - the demo story: no install, works while you're away, real provider receipts;
  - alerts when the agent endpoints fail or are abused, and a small load test (4 Dec);
  - **re-pin done 3 Dec** to `d6d1591` (155 commits): official `publisher_funded` router instead of our patch, runner and CRUSE from the runtime itself, Trusted Types and Connect-with-Otari fixes included. Still open from the list below: the build checks' `EVERY_SITE` convention for reads shared with every site, `check_partner` both ways on production after deploy, and the validator once published. Re-check upstream again before submitting.
  - **re-pin the Cognizant runtime** (checked 28 Nov: upstream `cognizant-ai-labs/agentic-web` is 86 commits past our pin `e342997`, at `90d561d`; the spec `docs/worldwide_agentic_web_mvp_spec.md` is unchanged, still MVP Profile 0.3, 18 Nov). For W3GENT, VoltParts and Mendwell:
    - replace our "free own-site router" foundation patch with the official `llm_router.publisher_funded: true`. Its anchors are gone upstream; `byok_router` must differ from `base_url`, which W3GENT's Otari router already does;
    - stop copying `runner.js` and `cruse.js` from the removed `examples/pizza_restaurant_agentified`: the skill runtime now has `render_cruse` itself;
    - follow the new build checks: a read shared with every site uses the bridge template's `EVERY_SITE` and only when the owner confirms it's public; shared writes never list `"*"` (ours already don't);
    - pick up the upstream fixes: Connect with Otari, Trusted Types, IME Enter, inert form copy;
    - rebuild, re-run every suite and `check_partner` both ways, then redeploy in the documented order;
  - **run the official validation script** that the upstream README says will be published before the deadline, and record its result in the evidence.
- [ ] After all hackathon gates: agentify workspace (owner wants it started if time allows).

## UI notes from the owner (4 Dec, noted for later: do not start until the owner says)

- [x] Ask agent, Agent activity tab: the agent card is white and its name cannot be read. (fixed in the SaaS refine; `web/e2e/polish.spec.ts` "readable agent card")
- [x] Ask agent header: use the W3GENT logo in place of the orange ball. (polish.spec "shows the logo")
- [x] Ask agent chat: "New chat" is badly placed (below the message box). (polish.spec "New chat above the messages")
- [x] Sites (the header's site dropdown): show each website's favicon in place of the coloured ball. (`SiteIcon`; polish.spec "one with an icon shows it")
- [x] Easy step-by-step tutorial for new users, with a "Skip tutorial" option. (polish.spec "tutorial"; Replay in Help & docs, refine-pages)

## Deferred minor findings (fold into the plan that touches the same code; otherwise Plan 8)

Differentiator 7 (review, 4 Dec):
- [ ] Older public routes still count refused requests (each costs a D1 write).
- [ ] A site check upserts two row writes (the `checked_at` index).
- [ ] A2A: `id: null` is refused; a missing `A2A-Version` is served as 1.0.
- [ ] Not tried from Claude Code, Claude Desktop or Cursor.

Differentiator 3 (final review, 3 Dec):
- [ ] A second caller's tick silently stops telling the first; the window doesn't say so.
- [ ] The window shows the box unticked when the caller is already told.
- [ ] Callback answers of 4xx other than 410 are retried.
- [ ] A draft or ticked create makes three outbound fetches against an allowance sized for two.
- [ ] Adding a callback records no activity entry.
- [ ] `patch-runtime.mjs` doesn't syntax-check `action-transport.js`.
- [ ] The capabilities v1 schema gained `events` without a version bump.

O3 (final review, 3 Dec):
- [ ] Unknown action names and made-up callers are counted; a hook-sourced "new site called you" isn't labelled as the hook's.
- [ ] Replacing a site's only hook key counts `hook_first_report` again.
- [ ] The hook's row caps don't count index rows or the fixed per-report writes.
- [ ] SKILL.md name and description can carry tags or a reserved slug; Markdown links in third-party descriptions aren't escaped.
- [x] The MCP starter echoes any protocolVersion and answers batches with 202. (fixed 4 Dec)
- [ ] A failed declaration check disables the kit download until reload.
- [ ] The public dashboard carries the hook's last report time to the millisecond, and says "your hook" to visitors.
- [ ] The owner's own runs through W3GENT count as W3GENT calls.
- [ ] No browser test of the hook inside a real bridge frame.

O2 (final review, 2 Dec):
- [ ] W3GENT's own row is folded into "Other sites" under 3 calls and counts as "a new site called you"; "1 sites" plural.
- [ ] An unknown Access `kid` isn't refetched, so the ops console refuses for up to an hour after Access rotates its key.
- [ ] Ops holds don't hold: a revoked public dashboard can be turned on again at once; "Hide listing" has no undo; `expireHiddenListings` can delete an ops-hidden row.
- [ ] Indexes on `action_attempts(watch_event_id)` and `sites(network_url)`.
- [ ] `site_events`, `site_callers`, `product_samples` and `ops_actions` are never pruned.
- [ ] The every-minute `ops_state` write is about 1,440 D1 writes a day.
- [ ] The Inbox works out "waiting" over the newest 60 alerts only.
- [ ] Callers/Overview show "not_verified" verbatim if verification lapses while the page is open.
- [ ] `InstallSupport` can miss a `beforeinstallprompt` that fires before hydration.
- [ ] The public Callers table shows outcome counts of 1–2 (calls, not people).
- [ ] The owner pass doesn't count D1 queries against the per-invocation cap (it has its own invocation and caps of 6 sites and 3 pushes).

SaaS refine (final review, 16 Dec):
- [ ] Compare rows don't show the feed's source time (spec §7.2).
- [ ] The Together line reads "done Next slot in 3 days".
- [ ] A pasted site with several feeds offers only the first in the sentence builder.
- [ ] `/app/waits/new?site=http://` throws in `fromParams`.
- [ ] "Looking…" can stick if the source lookup throws.
- [ ] A failed category save doesn't roll the select back.
- [ ] Capability tags have no length cap.
- [ ] `MovedTo` drops the query for `/app/list` and `/app/capabilities`, and builds `health#listing#<hash>`.
- [ ] Leftovers: the palette's Dashboard entry points at `/app/overview`; dead `app/activity` page; empty `app/trip` folder; the site `Gate` still uses ws-* classes.

O1 (final review, 2 Dec):
- [x] Health sections are in a fixed order, so a failing full test isn't on top. (fixed 16 Dec, refine Task 15: `fixFirst`; e2e refine-site "Health puts a failing section first")
- [ ] Health's agent package section has no PackageCheck prefilled with the site.
- [x] Watches still shows "Loading…" instead of a skeleton. (fixed 16 Dec, refine Task 12: Waits pages use shaped skeletons)
- [ ] Actions & kit says "None yet" for shares while capabilities load.
- [ ] MovedTo: `/app/list#x` becomes `…#listing#x`; the capabilities fallback is `/app?add=1`, which forces onboarding for someone with watches but no sites.
- [x] Settings' `querySelector(location.hash)` throws on a hash that isn't a valid selector. (fixed; refine Task 14 tabs by `?tab=`/#anchor; e2e refine-pages and o2 "hash that isn't a selector")
- [ ] An unverified site's public dashboard can't be turned off in the UI (it shows paused; DELETE works).
- [ ] `sites.js` comment says a daily recheck writes `files_check`; O2's daily recheck makes it true.
- [x] The phone More sheet has no Esc close or focus handling. (fixed; e2e o2 and refine-shell "More closes with Esc", focus returns to More)
- [ ] `SiteSwitcher` defines `Row` inside render.
- [ ] Test gaps: runtime boot counted by nodes, not a boot spy; no UI e2e for the "couldn't reach" copy, the switcher group flip after inline verification, onboarding's 30 s timing, or the switcher and tab row at 375 px.

Plan 7b (final review, 26 Nov):
- [ ] A UTF-8 BOM before integrity.json is accepted.
- [ ] Spec §2 rules not enforced (payload types, UTF-8/no NUL, Windows-reserved names, the 256-payload count, local-header-only data-descriptor flag, CRC-32, manifest schema), so "Verified" may show for a package a WebAgentica reader refuses.
- [ ] `atob` accepts unpadded base64 and whitespace for the key and signature.
- [ ] The agent-package link regex matches data-rel/data-href, counts links in comments and scripts, ignores `<base href>`, and doesn't check the page's content type.
- [ ] The consent copy says "home page" though a deep page or the package itself may be read.
- [ ] "90 seconds" is the runtime's start deadline, not a hard cap.
- [ ] PackageCard shows unknown sideEffects as "reads", has no tools-truncated note, and list keys can repeat.
- [ ] safeFetch returns on an over-cap content-length without cancelling the body.
- [ ] The signed index has no entry cap against WebAgentica's 1 MiB reader limit; importSigningKey doesn't check x against d.
- [ ] A package check whose activity write fails returns 500 after storing the check.
- [ ] Test gaps: no local/central name-mismatch test, no cross-implementation golden vector, no real-concurrency index test, the activity retry path isn't asserted.

Plan 7 (final review, 26 Nov):
- [x] Two windows confirmed within about a second can both create the same watch (the check and the insert are separate statements). (fixed 3 Dec)
- [ ] An external start links by origin and action, not by the site's `network_url`.
- [ ] `requestedBy` isn't checked against the caller list on the server (only same-origin pages can POST).
- [ ] `startArgs` accepts `http://` providers on production; the window ensures a workspace before the Worker refuses.
- [ ] Result shapes add `code` on refusals and `provider: null` on the public route (the plan said exact shapes).
- [ ] Enter doesn't start the watch in W3GENT's window (focus starts on the heading).
- [ ] `list_public_watchable` passes the Worker's JSON through instead of picking fields.
- [ ] Test gaps: push-before-POST order and concurrent confirms aren't asserted; no external `item_not_found` Worker test; the private-address test checks only non-200.
- [ ] Mendwell's `/bridge` CSP widening for W3GENT isn't needed.
- [ ] The public watchable route has no global daily cap (per IP only).
- [ ] A proxy timeout on `POST /watches/external` reads as a refusal though the watch may exist.

Plan 6 (final review, 26 Nov):
- [ ] One non-transient daily failure (a WAF 403, a redirect) withdraws a watch for good; require two, or let resume re-check.
- [x] `POST /watches/draft` has no daily limit (two outbound fetches each) (Plan 7, evidence `docs/evidence/plan-07`).
- [ ] A second alert for the same watch silently replaces a notification still on screen (no `renotify`).
- [x] The alert page finds events only among the latest 50 (Plan 7, evidence `docs/evidence/plan-07`).
- [ ] An item that vanishes from the feed keeps `last_match`, so a later restock doesn't alert.
- [x] Watch create uses the daily write allowance before validating; pause/resume/delete don't count; no-op pause/resume record activity; an empty composer value becomes 0 (Plan 7, evidence `docs/evidence/plan-07`).
- [ ] `expireHiddenListings` stops on one malformed `files_check`.
- [ ] Test gaps: no e2e registers the real service worker / `pushManager.subscribe` (unit fakes + the owner-run check); the Worker stale test's T0 is past regardless.

Plan 5 (final review, 25 Nov):
- [ ] An `unavailable` embed view sends `frame-ancestors 'none'`, so hosts see a refused frame instead of "couldn't check".
- [ ] The embed view's declaration fetch uses the 8 s default while the middleware waits 3 s.
- [x] `buildCsp` defaults to scope "app" (the permissive one); default to "page" (Plan 6, evidence `docs/evidence/plan-06`).
- [x] Requests with `next-router-prefetch` skip the middleware on `/embed` (no CSP; the page trusts a client `x-w3g-embed` for that response only). (fixed 3 Dec)
- [ ] No-op pause/resume still record activity; share controls have no daily limit.
- [ ] Embed events for write kinds are accepted on read shares.
- [x] Schema and parser differ on empty name/description and duplicate `embed_origins` (Plan 6, evidence `docs/evidence/plan-06`).
- [ ] The snippet takes W3GENT's origin from its own `src`, so a self-hosted copy frames the wrong origin.
- [x] Test gap: the unknown write outcome is covered by one e2e (window closed) only (Plan 6: a second path on the alert page, evidence `docs/evidence/plan-06`).
- [ ] Embed result rows stack label above value (`grid-cols-[auto,1fr]` isn't a Tailwind v4 class; use `[auto_1fr]`).

Plan 4 (final review, 25 Nov):
- [ ] NANDA flag matches by host: a sub-path listing inherits its host's flag; apply it only to bare-origin entries.
- [x] `index.json` order is listed-first by date: say in Docs that the file's order has no meaning, or sort neutrally (Plan 7b, evidence `docs/evidence/plan-07b`).
- [x] Directory network URLs are guessed from `<name>.network.json` and published; mark them as guessed or drop them (Plan 7b: `networkUrlGuessed`, evidence `docs/evidence/plan-07b`).
- [x] Listing a slow site can outlast the 8 s proxy timeout: slow routes get 25 s (Plan 5, evidence `docs/evidence/plan-05`).
- [ ] The recheck picks the owner's verification row by base, not by the listed network.
- [x] Hidden listings never expire; delete a proof-gone row after N days (Plan 6: 30 days from `hidden_at`, evidence `docs/evidence/plan-06`).
- [ ] `WS_COMPARE_RUNS_DAY` limits only the activity record; the Compare page ignores its 429.
- [ ] Compare can rely on a consent approved earlier for another purpose (spec-sanctioned); note it on the page.
- [ ] The checklist doesn't flag a HOCON network file the server will refuse.
- [ ] Test gaps: Shuffle again asserts only the seed; no pre-deploy test of the Next `/index.json` route; the listing e2e uses the real `/index`.

Plan 3 (final review, 24 Nov):
- [x] A shared report joins the site's current snapshot with an old test: store a snapshot hash with each test. (fixed 3 Dec)
- [x] `importSite` downloads the whole site list to find one site: add `?networkUrl=` (Plan 4 Task 5).
- [x] A transient verification-check failure un-verifies a site: downgrade only on a 200 without the code, or a 404 (Plan 4 final review #2, 7-day grace).
- [x] safe-fetch misses `[::7f00:1]`, `64:ff9b::/96`, `2002::/16`, `198.18/15`, `224/4`+ and `localhost.` (Plan 4 Task 1).
- [ ] Model-warning dialog: Escape to cancel and a focus trap.
- [x] A crafted snapshot can crash a component: the Worker validates its shape (Plan 5, evidence `docs/evidence/plan-05`).
- [x] The race path records `site.added` for an existing row (Plan 5, evidence `docs/evidence/plan-05`).
- [ ] Same-host partners (two sites on one host) aren't counted as partner hops.
- [x] `noindex` on `/report/[token]` (Plan 5, evidence `docs/evidence/plan-05`).
- [ ] Report copy before any test: `grounded` says "the test didn't use them" and `key_isolation` says "sent it only to your router" even when no test has run.

Plan 2:
- [x] Stream-limit the 512 KB cap (Plan 3 Task 1).
- [x] A deeply nested file reports invalid (Plan 3 Task 1).
- [x] Concurrent imports upsert (Plan 3 Task 3).
- [x] Hop consent names the partner, its host and the request text (Plan 3 Task 6; the runtime gives no scheme).
- [x] Scope the `https:` connect/frame CSP to `/app/*`; keep `/` and the bridge tight (Plan 5, evidence `docs/evidence/plan-05`).
- [x] `list_sites` / `inspect_site` agent tools should return summaries, not full snapshots and steps (Plan 4 Task 7).
- [x] Accept a pasted `…/agent-manifest.json` (Plan 3 Task 2).
- [x] `/directory` should report `fetchedAt` when cached (Plan 4 Task 2).

Plan 1:
- [ ] M1 chat errors show raw JSON; align the proxy `{ok,reason}` and Worker `{error:{message}}` shapes.
- [ ] M2 the "free demo AI not available" text should hint at bring-your-own-key.
- [ ] M4 clearing an already-deleted workspace returns 401 and keeps the cookie.
- [ ] M6 every read writes `last_seen` (a D1 write per read).
- [x] M7 a body that breaks mid-read in the `/api` proxy gives `backend_unavailable` (Plan 5, evidence `docs/evidence/plan-05`).
- [ ] M8 the CORS-scope unit test is narrower than production (harmless).
- [ ] M10 use the `__Host-` cookie prefix.
- [x] M11 Docs page links to the spec files (Plan 5, evidence `docs/evidence/plan-05`).
- [ ] M12 agent panel tabs: `aria-controls` and arrow keys.
- [ ] M13 the build doesn't check `web/.official` for local edits.
- [x] M14 stray escapes in the middleware matcher (Plan 5, evidence `docs/evidence/plan-05`).

## Waiting on the owner

- [x] Vercel firewall rate limit for `/mcp`, `/a2a`, `/api/v1/check` and `/badge.svg` (added 4 Dec, evidence `docs/evidence/plan-d7`).
- [ ] Connect W3GENT's MCP server from your own Claude Code: `claude mcp add --transport http w3gent https://w3gent.vercel.app/mcp`.
- [ ] Register W3GENT in NANDA Index (a personal org verified by email; a DNS TXT challenge isn't possible on `vercel.app`).
- [ ] Watch push on production in your own Chrome (the built-in browser can't grant notifications): the owner-run check in `docs/evidence/plan-06/README.md`. Expect exactly one notification with every W3GENT tab closed, then the recheck and VoltParts' window.
- [ ] Add W3GENT's signed index in the WebAgentica Chrome Agent Browser (Settings → Search: `https://w3gent.vercel.app/index.agents.json`, pin the key at `/index.agents.pub.pem`) and confirm it loads; see `docs/evidence/plan-07b/README.md`.
- [ ] Start a watch from Mendwell on production in your own Chrome (the built-in browser blocks the pop-up Claude opens): the owner-run check in `docs/evidence/plan-07/README.md`.
- [ ] Try a production write from the test page in your own browser (the built-in browser blocks pop-ups Claude opens): a `reserve_part` share on `https://w3gent-embed-test.vercel.app`, VoltParts' window should say "for a page on w3gent-embed-test.vercel.app". Confirm makes a real demo reservation; Cancel makes none.
- [ ] List VoltParts and Mendwell publicly: publish each site's W3GENT verification code at `/.well-known/w3gent-verify.txt` (an additive provider change), then List publicly.
- [ ] Devpost: give the Otari account email and one sentence of Otari feedback (W3GENT uses Otari as its bring-your-own-key router).

- [x] Push Plans 2 and 3 and merge them (PRs #2, #3, #4 merged 24 Nov).
- [ ] Delete the local `backup/pre-email-rewrite/*` branches when happy.
- [x] Make the repo public before submission (it is public; owner decided 17 Dec to keep it public through the hackathon).
- [ ] Demo story (after W3GENT is built).
