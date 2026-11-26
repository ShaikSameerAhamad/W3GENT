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

- [ ] Plan 8 Hardening and submission. Includes:
  - propose the `model_policy` format in the spec §7 discussion;
  - add W3GENT to `docs/agentic_websites.md` (the owner sends the PR);
  - Otari feedback for the Devpost form;
  - a published negative test suite with refusal counts for W3GENT's guarantees (consent, feed origin fixed by the provider, locked outcomes, no private fields to partners), as WebAgentica does for its contract;
  - the demo story: no install, works while you're away, real provider receipts.
- [ ] After all hackathon gates: agentify workspace (owner wants it started if time allows).

## Deferred minor findings (fold into the plan that touches the same code; otherwise Plan 8)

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
- [ ] Two windows confirmed within about a second can both create the same watch (the check and the insert are separate statements).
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
- [ ] Requests with `next-router-prefetch` skip the middleware on `/embed` (no CSP; the page trusts a client `x-w3g-embed` for that response only).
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
- [ ] A shared report joins the site's current snapshot with an old test: store a snapshot hash with each test.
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

- [ ] Register W3GENT in NANDA Index (a personal org verified by email; a DNS TXT challenge isn't possible on `vercel.app`).
- [ ] Watch push on production in your own Chrome (the built-in browser can't grant notifications): the owner-run check in `docs/evidence/plan-06/README.md`. Expect exactly one notification with every W3GENT tab closed, then the recheck and VoltParts' window.
- [ ] Add W3GENT's signed index in the WebAgentica Chrome Agent Browser (Settings → Search: `https://w3gent.vercel.app/index.agents.json`, pin the key at `/index.agents.pub.pem`) and confirm it loads; see `docs/evidence/plan-07b/README.md`.
- [ ] Start a watch from Mendwell on production in your own Chrome (the built-in browser blocks the pop-up Claude opens): the owner-run check in `docs/evidence/plan-07/README.md`.
- [ ] Try a production write from the test page in your own browser (the built-in browser blocks pop-ups Claude opens): a `reserve_part` share on `https://w3gent-embed-test.vercel.app`, VoltParts' window should say "for a page on w3gent-embed-test.vercel.app". Confirm makes a real demo reservation; Cancel makes none.
- [ ] List VoltParts and Mendwell publicly: publish each site's W3GENT verification code at `/.well-known/w3gent-verify.txt` (an additive provider change), then List publicly.
- [ ] Devpost: give the Otari account email and one sentence of Otari feedback (W3GENT uses Otari as its bring-your-own-key router).

- [x] Push Plans 2 and 3 and merge them (PRs #2, #3, #4 merged 24 Nov).
- [ ] Delete the local `backup/pre-email-rewrite/*` branches when happy.
- [ ] Make the repo public before submission.
- [ ] Demo story (after W3GENT is built).
