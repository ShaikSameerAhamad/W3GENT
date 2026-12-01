# W3GENT Differentiators D1: Who's waiting, the agent inbox and the receipts wallet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first three of the seven agreed differentiators (PRIORITIES, "Differentiators", items 1, 2 and 6), fully, on production:
1. **Who's waiting.** A verified site owner sees, per declared item, how many workspaces watch it, how many joined today, the conditions they use and where the watches were started. Counts only, with a minimum group size of 3. Shown on the owner's site page in W3GENT and in VoltParts' and Mendwell's own admin pages.
2. **An installable agent inbox.** W3GENT installs as a web app (manifest, PNG icons, an offline page) and opens on one Inbox: alerts, receipts, and alerts that wait for the person's confirmation. Push works on Android Chrome.
3. **A receipts wallet.** Every provider receipt W3GENT handled is in one place, re-checked against the provider's own check link, exportable, and recorded in the hash-linked activity.

**Architecture:**
- **The Worker** gets three small modules:
  - `demand.js`: aggregate counts over `watches` for one origin, the owner route, demand keys, and a public route a provider's server calls with its key;
  - `receipts.js`: the wallet list, checks against the provider's check link, and the export;
  - `inbox.js`: one read that merges alerts, waiting alerts and receipts, plus "Not now".
  - Migration 0012 adds the columns and tables.
- **The providers** (VoltParts, Mendwell) get:
  - a public receipt check route, `GET /api/receipts/check?reference=&check=`. The check token is derived from the receipt's existing proof, so there is no new secret and no migration. It answers status only, never personal data;
  - a `verifyUrl` in their window's success result;
  - a "Who's waiting on W3GENT" panel in their admin page, fetched server-side with a demand key held as a backend Worker secret.
- **The web app** gets:
  - the Inbox and Receipts pages, the Who's waiting panel, a web app manifest and icons;
  - a service worker with an offline page, registered on every `/app` page.

**Tech Stack:** As Plans 1–7b. No new dependencies. Icons are rendered once from the brand SVG with the Playwright that's already a dev dependency, and committed.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md`:
- §7.5 (the app);
- §7.7 (reuse: action attempts);
- §7.8 (watches and push);
- §7.9 (security and privacy);
- §7.12 (provider changes, additive only);
- §7.13.

A new §7.15 is written in Task 0. Checklist: `docs/superpowers/plans/PRIORITIES.md`, "Differentiators" items 1, 2 and 6, plus the minors folded in below. Upstream spec §7 future work: "Mobile application integration".

## Global Constraints

- **Plans 1–7b still hold.**
  - The branch is `feat/w3gent-owner-inbox-receipts`, cut from `main` at `f7b0b45`.
  - Commits are authored as `shaiksameer5861@gmail.com` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - The user approves push and merge.
- **Privacy floor:**
  - **Groups.** `DEMAND_MIN_GROUP = 3`.
    - Every number in a demand answer is a count of distinct workspaces. A count below 3 is sent as `null`, and the UI shows it as "fewer than 3".
    - An item with fewer than 3 watching workspaces isn't named. It counts only toward `hiddenItems`.
  - **What's counted.** Only `status='active'` watches are counted. No workspace ids, watch ids, times other than "today", chat text or personal data ever leave the Worker in a demand answer.
  - **Receipt checks** return no personal data. W3GENT stores only `reference`, the provider's status word (≤ 40 chars) and the check time.
- **Demand is per origin.** It is shown only when the verified site's base equals its origin, so a site at the root of its origin. Otherwise the reason is `demand_needs_root` (409) and the copy is "Demand is shown for sites at the root of their origin."
- **Demand keys:**
  - Format: `w3dk_` + 32 random bytes in base64url, so 43 chars, matching `^w3dk_[A-Za-z0-9_-]{43}$`. A key is shown once and stored as a sha256 hex.
  - Each verified site has one key: creating a new one replaces the old one.
  - A key works only while the site's verification is still `verified` with an unchanged base.
- **Public demand route:** `GET /public/demand?origin=<exact origin>` with `Authorization: Bearer <key>`.
  - Limits:
    - per IP, `IP_DEMAND_READS_DAY` 300, checked before the key lookup;
    - per key, `DEMAND_READS_DAY` 500.
  - Answers:
    - a wrong key, or a key for another origin, is 401 `invalid_key`;
    - the success answer has `Cache-Control: no-store`.
  - The web proxy forwards `authorization` only on routes flagged `forwardAuth: true`; this is the only one.
- **Demand answer** (exact shape, the same from the owner route and the public route): `{ ok: true, origin, generatedAt, minGroup: 3, items: [{ actionName, item, watching, joinedToday, conditions: [{ field, op, value, watching }], otherConditions, startedFrom: [{ host, watching }] }], hiddenItems }`.
  - `joinedToday` counts workspaces whose earliest active watch on that item was created on the current UTC day.
  - `otherConditions` counts the workspaces whose condition group is under 3, and is `null` when that count is itself under 3. A workspace with several watches on one item counts once in `watching`, and once in each condition group it uses.
  - `startedFrom` holds the host of `requested_by` for watches started from another site; watches started on W3GENT get the host `"w3gent.vercel.app"`.
  - `items` is sorted by `watching` descending, then by `item`. Each item lists at most 10 conditions.
- **The receipt check link** (the convention providers follow; it's documented in Docs):
  - A provider's window success result may carry `verifyUrl`. W3GENT keeps it only when it is a string of at most 500 chars, its origin equals the attempt's origin exactly, it has no credentials or fragment, and it is https (or loopback http when `VERIFY_ALLOW_LOOPBACK=1`). Otherwise W3GENT stores `null` and still keeps the receipt.
  - W3GENT GETs it server-side, with the existing SSRF guard, an 8 s timeout and a 4 KB cap.
  - A valid answer is JSON `{ ok: true, reference: <same as stored>, status: <string ≤ 40> }`. The results are:
    - **`valid`** for that answer;
    - **`not_found`** when the answer is `ok: false`;
    - **`mismatch`** when the reference differs;
    - **`unreachable`** for anything else.
- **The provider's check token** is `hex(sha256("w3gent-receipt-check-v1:" + proof)).slice(0, 32)`, compared in constant time.
  - The route answers `{ ok: true, reference, kind: "reservation" | "appointment", status, createdAt, demo: true }`, or `{ ok: false, reason: "Receipt not found." }` with 200.
  - It never returns names, emails, SKUs, totals or slots.
- **Receipt check limits:**
  - per workspace, `WS_RECEIPT_CHECKS_DAY` 100 (bucket `wrcheck:<day>`);
  - "Check all" checks at most 20 receipts per request, oldest check first, which keeps a free Worker under its 50 subrequests.
- **Activity:**
  - `action.attempt` gains `reference` when there is one;
  - a new kind, `receipt.checked`, records `{ origin, reference, result }`;
  - both are in the existing hash chain.
- **The inbox's waiting rule:** an alert is waiting when all of these hold:
  - its watch has a `followup_action`;
  - it was created within `INBOX_WAIT_DAYS` 7;
  - it has no `dismissed_at`;
  - it has no action attempt with status `confirmed` or `unknown`.
- **Installable:**
  - Manifest (served from `web/src/app/manifest.ts`):
    - `name` "W3GENT", `short_name` "W3GENT", description "Your agents for the open agentic web: watches, alerts and receipts.";
    - `id` and `start_url` `/app/inbox`, `scope` `/`, `display` `standalone`;
    - `background_color` and `theme_color` `#0a0d11`;
    - icons `/brand/icon-192.png`, `/brand/icon-512.png`, `/brand/icon-maskable-512.png` (`purpose: "maskable"`);
    - Apple touch icon `/brand/apple-touch-icon.png` (180).
  - The service worker:
    - caches only `/offline.html` and `/brand/icon-192.png` (cache `w3gent-shell-v1`; activate deletes any other cache);
    - answers only same-origin navigations under `/app` with network-first and the offline page as the fallback;
    - never caches API responses or any other page.
- **Exact copy** is given in each task; any copy not given follows the tone of existing pages: plain, short, no hype.

## Review Focus

1. **A small provider whose single visitor watches one item.** The owner, the provider's admin and the public route all show no item name and no number for it: only `hiddenItems: 1`, and "No item has 3 or more watchers yet." on screen. Tested in Task 1 (Worker) and Task 2 (UI).
2. **A demand key that outlives ownership.** After the verification fails, the base changes, or a new key is created, the old key gets 401 `invalid_key`, and the provider admin shows "W3GENT refused this key. Create a new one on W3GENT." Tested in Task 1 and Task 4.
3. **A provider's check link that lies, hangs, redirects or points to another origin.** Another origin is dropped at save time. A redirect or a hang gives `unreachable` within 8 s, and a different reference gives `mismatch`. Nothing private is fetched. Tested in Task 5.
4. **The phone is offline, or the app is opened from the home screen with no connection.** `/app/*` shows the offline page, not the browser's error. The Inbox shows its last copy with the offline line, and nothing is retried in a loop. Tested in Task 8 and Task 9.
5. **Two alerts for one watch while the first is still on screen.** The second replaces the first and alerts again (`renotify`). Clicking it opens the newest alert. Tested in Task 8.

---

### Task 0: Record the decisions and the checklist

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md` (new §7.15 after §7.14), and `docs/superpowers/plans/PRIORITIES.md`, which already has the uncommitted 28 Nov edits on `main`.

- [ ] **Step 1:** Add "### 7.15 Owner value, inbox and receipts (amendment, 1 Dec)" with the Global Constraints' decisions:
  - the privacy floor and per-origin demand;
  - demand keys and the public route;
  - the receipt check link convention and the provider token;
  - the waiting rule;
  - the installable app and the service worker's narrow cache. This reverses Plan 6's "caches nothing" for exactly the offline page and one icon;
  - "partner calls": receipts from acting on a watch that another site started are listed with "Started from <host>". Two-site plans (item 4) add their own source in their own plan.
- [ ] **Step 2:** Commit the PRIORITIES edits and §7.15 together: `docs: differentiators scope and design 7.15 for owner demand, inbox and receipts`.

### Task 1: Worker — Who's waiting (counts, owner route, demand keys, public route)

**Files:**
- Create:
  - `worker/migrations/0012_owner_inbox_receipts.sql`, containing:
    - `demand_keys(id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, site_id TEXT NOT NULL UNIQUE, origin TEXT NOT NULL, key_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, last_used_at TEXT)`;
    - `CREATE INDEX watches_by_origin ON watches(origin, status)`;
    - on `action_attempts`, the columns `verify_url TEXT`, `check_result TEXT`, `provider_status TEXT` and `checked_at TEXT`;
    - on `watch_events`, the column `dismissed_at TEXT`;
  - `worker/src/demand.js`;
  - `worker/tests/demand.test.mjs`.
- Modify:
  - `worker/src/index.js`: put `/public/demand` before the workspace check, as `/public/watchable` is;
  - the workspace route chain;
  - forgetting the workspace deletes its `demand_keys`;
  - removing a site deletes its key;
  - `worker/wrangler.toml`: vars `IP_DEMAND_READS_DAY = "300"` and `DEMAND_READS_DAY = "500"`;
  - `web/src/server/backend.js`:
    - add routes `GET sites/<id>/demand`, `POST sites/<id>/demand-key` and `DELETE sites/<id>/demand-key`;
    - add `GET public/demand` with `public: true, forwardAuth: true`;
    - forward `authorization` only when `forwardAuth`;
  - `web/tests/backend.test.mjs`, or whichever test covers `ALLOWED_ROUTES` today.

**Interfaces:**
- Consumes: `hit`/`utcDay` (`limits.js`), `json`/`err` (`http.js`), `exactOrigin` (`declaration.js`), `recordActivity`, the `site_verifications` row (`status`, `base`), and `baseOf` as `shares.js` uses it.
- **Produces:**
  - `DEMAND_MIN_GROUP = 3`;
  - `demandFor(db, origin: string, nowIso: string) → DemandAnswer`, the exact shape in Global Constraints;
  - `demandRoute(db, ws, request, path, now, env) → Response | null`. It handles:
    - `GET /sites/:id/demand`;
    - `POST /sites/:id/demand-key`, which returns `{ ok: true, key, origin, endpoint: "<W3GENT_ORIGIN>/api/public/demand?origin=<origin>" }` once and records activity `demand.key_created { origin }`;
    - `DELETE /sites/:id/demand-key`, which returns `{ ok: true }` and records `demand.key_revoked { origin }`;
    - `GET /sites/:id/demand` also returns `keyCreatedAt: string | null`;
  - `publicDemandRoute(db, request, env, now) → Response`.
  - Reasons: `not_verified` (403), `demand_needs_root` (409), `invalid_key` (401), `invalid_origin` (400), `rate_limited` (429), `not_found` (404).

- [ ] **Step 1: Write the failing tests** in `demand.test.mjs`. Seed watches with the D1 stub:
  - `counts are distinct workspaces, only active watches, sorted by watching then item`;
  - `an item under 3 workspaces is not named and counts in hiddenItems`;
  - `joinedToday counts workspaces whose first active watch on the item is from today's UTC day, null under 3`;
  - `condition groups under 3 fold into otherConditions, which is null under 3; at most 10 conditions`;
  - `startedFrom groups by requested_by host, W3GENT-started as w3gent.vercel.app, under 3 folded away`;
  - `the owner route needs a verified site and a base equal to its origin`;
  - `a demand key is shown once, stored hashed, replaced by a new one, and revoked`;
  - `the public route answers the same shape for the key's origin and refuses another origin with invalid_key`;
  - `a key stops working when the verification fails or its base changes`;
  - `the public route is limited per IP before lookup and per key`;
  - `the answer never contains workspace ids, watch ids or created_at values` (assert on the JSON text against the seeded ids).
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the migration, `demand.js` (one grouped query per answer part, all over `watches_by_origin`), the routes, the cleanup on forget and on remove, the proxy routes and `forwardAuth`.
- [ ] **Step 4: Run** `cd worker && npm test` and `cd web && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): who's waiting — anonymous demand counts for verified owners, with a demand key for their own admin`.

### Task 2: Web — the Who's waiting panel and Docs

**Files:**
- Create: `web/src/components/app/DemandPanel.tsx`.
- Modify:
  - `web/src/app/app/sites/[id]/page.tsx`: show the panel under `SiteSharesPanel` when verified;
  - `web/src/app/app/docs/page.tsx`: new section `#whos-waiting`, covering the counts, the floor of 3, the key, the endpoint and a `curl` example with a placeholder key.

**Interfaces:** Consumes Task 1's routes through `apiJson` (`reuse.ts`).

Copy (exact):
- Heading: "Who's waiting".
- Intro: "Workspaces on W3GENT watching your declared items. Counts only: a number under 3 shows as \"fewer than 3\", and no one's identity or data is shared."
- An item row: "<item> · <watching> watching · <joinedToday or "fewer than 3"> joined today".
- Conditions, one line each: "<field> <op symbol> <value> · <n>". Then "Other conditions · <n or "fewer than 3">" when `otherConditions` isn't 0.
- Started from: "Started from: W3GENT <n> · <host> <n>".
- Empty states:
  - "No one watches this site's items on W3GENT yet." when `items` is empty and `hiddenItems` is 0;
  - "No item has 3 or more watchers yet." when `items` is empty and `hiddenItems` is greater than 0.
- Not at the root: "Demand is shown for sites at the root of their origin."
- Key section:
  - heading "Show this in your own admin";
  - button "Create a demand key", which becomes "Replace key" when a key exists, plus a "Revoke key" button;
  - after create: "Copy this key now; W3GENT shows it once." Then the key in a read-only field with "Copy", and "Your server sends it as Authorization: Bearer <key> to <endpoint>."
  - The panel never stores the key: it leaves memory on reload.

- [ ] **Step 1: Write the e2e test** in `web/e2e/owner.spec.ts`: `a verified owner sees who's waiting, and the key is shown once`.
  - Verify the `shop` fixture the way `discover.spec.ts` verifies `verified`.
  - Start watches on `BAT-1` from 3 browser contexts and on `CHR-2` from 1.
  - Assert that `BAT-1 · 3 watching` shows, that `CHR-2` doesn't appear, and that "Create a demand key" shows a key matching the format.
  - Assert that a reload doesn't show the key, and that Revoke removes "Replace key".
- [ ] **Step 2: Run** `cd web && npx playwright test -c e2e/playwright.config.ts owner`. Expected: FAIL.
- [ ] **Step 3: Implement** `DemandPanel` and the Docs section.
- [ ] **Step 4: Run** the spec again, plus `npx tsc --noEmit` and `npx eslint src e2e scripts`. Expected: pass, clean.
- [ ] **Step 5: Commit** `feat(web): who's waiting panel on the owner's site page`.

### Task 3: Providers — the receipt check link

**Files:**
- Modify:
  - `provider-sites/backend-worker/src/index.js`: route `GET /api/receipts/check`. MODE `a` looks in `reservations` and returns `kind: "reservation"`; MODE `b` looks in `appointments` and returns `kind: "appointment"`;
  - `provider-sites/backend-worker/src/crypto.js`: `receiptCheckToken(proof) → Promise<string>` and a constant-time compare, reusing what's there if it exists;
  - `provider-sites/voltparts/api/index.js` and `provider-sites/mendwell/api/index.js`: add `receipts/check` to `READ`;
  - `provider-sites/voltparts/public/bridge/reserve-part-window.js` and `provider-sites/mendwell/public/bridge/book-appointment-window.js`: `success()` adds `verifyUrl: location.origin + "/api/receipts/check?reference=<ref>&check=<token>"`. The window gets the token from the write's answer: the backend's create routes return `check` next to `proof`;
  - both network files' agent instructions add: "The verifyUrl in a receipt is for the visitor's records; don't repeat it in chat."
- Test: `provider-sites/backend-worker/tests/business.test.mjs`, `provider-sites/tests/bridge-writes.test.mjs`.

**Interfaces:** Produces the HTTP contract in Global Constraints ("the provider's check token"). Task 5 consumes it.

- [ ] **Step 1: Write the failing tests:**
  - `a reservation's check token verifies and answers status only` (assert the keys are exactly `ok, reference, kind, status, createdAt, demo`);
  - `a wrong token and an unknown reference answer ok false without saying which`;
  - `the appointment site answers kind appointment`;
  - `the window's success result carries a same-origin verifyUrl, and never the proof`;
  - `receipts/check is a read route on both sites`.
- [ ] **Step 2: Run** `cd provider-sites && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the route, the token, the create answers, the windows, the READ sets and the instruction line.
- [ ] **Step 4: Run** `cd provider-sites && npm test`, then `node scripts/build-local.mjs voltparts` and `node scripts/build-local.mjs mendwell`. Expected: pass, and both build.
- [ ] **Step 5: Commit** `feat(providers): a public receipt check link that answers status only`.

### Task 4: Providers — "Who's waiting on W3GENT" in their own admin

**Files:**
- Modify:
  - `provider-sites/backend-worker/src/admin.js`: route `GET /admin/demand` (admin token required, as the other admin routes are). It fetches `${W3GENT_ORIGIN || "https://w3gent.vercel.app"}/api/public/demand?origin=${SITE_ORIGIN}` with `authorization: Bearer ${W3GENT_DEMAND_KEY}` and an 8 s timeout. It answers:
    - `{ ok: true, configured: false }` when the secret is unset;
    - `{ ok: true, configured: true, demand }` on success;
    - `{ ok: false, reason: "W3GENT refused this key. Create a new one on W3GENT." }` on 401;
    - `{ ok: false, reason: "W3GENT is unavailable. Try again later." }` otherwise;
  - `provider-sites/backend-worker/wrangler.toml` and `workers.json`: add the var `SITE_ORIGIN` per Worker (VoltParts `https://voltparts-agentic.vercel.app`, Mendwell `https://mendwell-agentic.vercel.app`). `W3GENT_DEMAND_KEY` is a secret and isn't recorded;
  - `provider-sites/{voltparts,mendwell}/api/admin.js`: add `demand: "GET"` to `ROUTES`;
  - `provider-sites/{voltparts,mendwell}/public/admin.js` and `admin-core.js`: a panel that renders the same copy as Task 2's item rows, from shared code where the sites already share admin code (the `shared/` drift test covers it).
  - Admin copy:
    - heading "Who's waiting on W3GENT";
    - when not configured: "Not connected. On W3GENT, verify this site, open it and create a demand key, then set it as this backend's W3GENT_DEMAND_KEY secret.";
    - the Task 2 empty states.
- Test: `provider-sites/backend-worker/tests/admin.test.mjs`, `provider-sites/tests/admin-ui.test.mjs`.

**Interfaces:** Consumes Task 1's public route and answer shape.

- [ ] **Step 1: Write the failing tests:**
  - `admin demand needs the admin token`;
  - `with no key it answers configured false and fetches nothing`;
  - `it sends the key only to W3GENT's origin, for this site's origin`;
  - `a 401 from W3GENT gives the new-key sentence`;
  - `the admin panel renders counts, fewer than 3 and both empty states`.
- [ ] **Step 2: Run** `cd provider-sites && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd provider-sites && npm test`. Expected: pass.
- [ ] **Step 5: Commit** `feat(providers): who's waiting on W3GENT in the owner's admin`.

### Task 5: Worker — the receipts wallet, its checks and its export

**Files:**
- Create: `worker/src/receipts.js`, `worker/tests/receipts.test.mjs`.
- Modify:
  - `worker/src/shares.js`:
    - `attempt` accepts an optional `verifyUrl`, kept by the rule in Global Constraints;
    - `action.attempt` activity adds `reference`;
  - folded Plan 5 minors in `shares.js`:
    - share pause, resume and revoke count against `wshare:<day>` (`WS_SHARE_CONTROLS_DAY` 200);
    - a no-op pause or resume records no activity;
    - embed events of write kinds (`write_opened`, `confirmed`, `cancelled`, `unknown`) are refused with 400 `invalid_event` on a share whose effect is `read`;
  - `worker/src/index.js` (routes);
  - `web/src/server/backend.js`: add `GET receipts`, `POST receipts/check`, `POST receipts/<att id>/check` (both `slow`), and `GET receipts/export`.

**Interfaces:**
- Consumes: `safeFetchText(url, { allowLoopback, timeoutMs: 8000, maxBytes: 4096 })` (`safe-fetch.js`; match its real option names), `loopback(env)` (`capabilities.js`), `recordActivity`.
- **Produces:**
  - `Receipt` = `{ id, provider, origin, actionName, via: "share" | "watch", startedFrom: string | null, status: "confirmed" | "unknown", reference: string | null, summary: string | null, verifyUrl: string | null, check: { result: "valid" | "not_found" | "mismatch" | "unreachable", providerStatus: string | null, checkedAt } | null, createdAt }`;
  - `GET /receipts` returns `{ ok: true, receipts: Receipt[] }`: newest first, at most 200, statuses `confirmed` and `unknown` only. `provider` comes from the share's or the watch's `provider_name`; `startedFrom` is the watch's `requested_by` host;
  - `POST /receipts/:id/check` returns `{ ok: true, receipt }`. With no `verifyUrl` it's 409 `no_check_link`;
  - `POST /receipts/check` returns `{ ok: true, checked: number, receipts: Receipt[] }`, for at most 20 receipts with links, oldest `checked_at` (or never checked) first;
  - `GET /receipts/export` returns `{ format: "w3gent-receipts-v1", exportedAt, activityChainHead, receipts: Receipt[] }` with `Content-Disposition: attachment; filename="w3gent-receipts.json"`.
  - `checkReceipt(db, ws, row, now, env) → Receipt`, used by both check routes. It records `receipt.checked`.
  - `toReceipt(row) → Receipt` (exported; Task 7 uses it) and `chainHead(db, workspaceId) → string | null` in `activity.js`.

- [ ] **Step 1: Write the failing tests** in `receipts.test.mjs`, with fake `fetch`:
  - `a verifyUrl on another origin, with a fragment, credentials or http is dropped and the receipt kept`;
  - `the wallet lists confirmed and unknown attempts from shares and watches with provider and startedFrom, never cancelled`;
  - `a check marks valid, not_found, mismatch and unreachable`, where unreachable covers a redirect, a non-JSON body, a 500 and a hang past 8 s;
  - `a private-address check link is never fetched`;
  - `a receipt without a link answers no_check_link`;
  - `check all checks at most 20, oldest first`;
  - `checks are limited per workspace per day`;
  - `the export carries the activity chain head and every receipt`;
  - `receipt.checked and action.attempt with reference are in the verified chain`;
  - `another workspace's receipt is not_found`;
  - the folded minors: `share controls have a daily limit`, `a no-op share pause records nothing`, `write events on a read share are refused`.
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** `receipts.js`, the `attempt` changes, the routes and the folded minors.
- [ ] **Step 4: Run** `cd worker && npm test` and `cd web && npm test`. Expected: all pass, including every Plan 5–7b test unchanged.
- [ ] **Step 5: Commit** `feat(worker): receipts wallet — provider check links, checks and export in the activity chain`.

### Task 6: Web — the Receipts page, and the check link passed through

**Files:**
- Create: `web/src/app/app/receipts/page.tsx`, `web/src/components/app/ReceiptCard.tsx`.
- Modify:
  - `web/src/lib/agentic/embed-run.js` (+ `.d.ts`): `classifyWrite` returns `verifyUrl` when the result has a string one (at most 500 chars; the Worker checks the rest);
  - `web/src/components/app/WatchEventAct.tsx` and `web/src/components/embed/EmbedView.tsx`: send `verifyUrl` in `POST /api/action-attempts`;
  - folded Plan 5 minor: EmbedView's result rows use `grid-cols-[auto_1fr]`;
  - `web/src/components/app/AppNav.tsx`: add "Receipts" after "Watches";
  - Docs: a new section `#receipts`, covering the check link convention for providers, with the exact answer shape;
  - `web/e2e/fixture-sites.mjs`: the `shop` fixture serves `GET /api/receipts/check` (reference `SHOP-0001`, check `shopcheck`, status `reserved`), and its `reserve_item` result adds `verifyUrl: <shop origin>/api/receipts/check?reference=SHOP-0001&check=shopcheck`.
- Test: `web/tests/embed-run.test.mjs`, `web/e2e/receipts.spec.ts`.

Copy (exact):
- Heading: "Receipts".
- Intro: "Every receipt a provider gave you through W3GENT. W3GENT checks each one with the provider's own check link; it never holds your booking or order."
- The `via` line:
  - "From a watch alert" or "From a share link";
  - with `startedFrom`: "From a watch alert · Started from <host>".
- Check states:
  - `valid`: "Provider confirms: <providerStatus> (checked <time>)";
  - `not_found`: "The provider says it has no such receipt.";
  - `mismatch`: "The provider answered for a different reference.";
  - `unreachable`: "Couldn't reach the provider's check link. Try again later.";
  - no link: "This provider gives no check link.";
  - `unknown` status: "Outcome unknown. Check with <provider> directly; W3GENT doesn't retry."
- Buttons: "Check with provider" (per receipt), "Check all", "Export".
- Empty state: "No receipts yet. When you act on an alert or a share link, the provider's receipt lands here."

- [ ] **Step 1: Write the failing tests:**
  - unit: `classifyWrite keeps verifyUrl and caps its length`;
  - e2e: `a reservation from an alert lands in Receipts and checks valid with the provider`. Use the Plan 6 watch flow against `shop`; then open `/app/receipts` and assert "SHOP-0001", then "Check with provider", then "Provider confirms: reserved".
  - e2e: `export downloads w3gent-receipts.json with the receipt`.
- [ ] **Step 2: Run** `cd web && npm test` and the e2e spec. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, the spec, `npx tsc --noEmit` and the lint. Expected: pass, clean.
- [ ] **Step 5: Commit** `feat(web): receipts wallet page; provider check links are passed through`.

### Task 7: Worker — the inbox

**Files:**
- Create: `worker/src/inbox.js`, `worker/tests/inbox.test.mjs`.
- Modify:
  - `worker/src/index.js`;
  - `web/src/server/backend.js`: add `GET inbox` and `POST inbox/dismiss`.

**Interfaces:**
- Consumes: `describe` (`watch-core.js`), `toEvent`/`toWatch` (`watches.js`), Task 5's `Receipt` mapping (export it from `receipts.js` as `toReceipt(row)`).
- **Produces:**
  - `GET /inbox` returns `{ ok: true, unread, waiting: InboxAlert[], latest: (InboxAlert | InboxReceipt)[] }`, where:
    - `InboxAlert` = `{ kind: "alert", id: eventId, watchId, title, field, observed, createdAt, seen: boolean, waiting: boolean, url: "/app/watches/<wid>/event/<eid>" }`;
    - `InboxReceipt` = `{ kind: "receipt", id, provider, summary, reference, status, createdAt, url: "/app/receipts#<id>" }`;
    - `latest` is at most 30 items, newest first; `waiting` is at most 20;
    - `unread` is the same count `GET /watches` gives today.
  - `POST /inbox/dismiss { eventId }` returns `{ ok: true }`. It is idempotent and answers `not_found` for another workspace's event. Dismissing never changes `seen`.

- [ ] **Step 1: Write the failing tests:**
  - `an alert with a follow-up and no confirmed or unknown attempt waits for 7 days`;
  - `a cancelled attempt still waits; a confirmed one doesn't`;
  - `dismiss removes it from waiting but not from latest`;
  - `latest merges alerts and receipts newest first, at most 30`;
  - `unread matches the watches route`;
  - `another workspace's alerts and receipts never appear`.
- [ ] **Step 2: Run** `cd worker && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd worker && npm test`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): one inbox of alerts, waiting alerts and receipts`.

### Task 8: Web — installable app, offline page and the Inbox page

**Files:**
- Create:
  - `web/src/app/manifest.ts`;
  - `web/public/offline.html` (self-contained, inline CSS, no scripts);
  - `web/scripts/make-icons.mjs`: renders `public/brand/icon-colour-on-dark.svg` with Playwright's Chromium at 192, 512 and 180 sizes, plus a maskable 512 with the icon at 80% on `#0a0d11`. The PNGs it writes to `public/brand/` are committed;
  - `web/src/app/app/inbox/page.tsx`;
  - `web/src/components/app/InstallSupport.tsx`, a client component that registers `/sw.js` when supported and offers install.
- Modify:
  - `web/public/sw.js`:
    - the shell cache and the navigation fallback, per Global Constraints;
    - `safeUrl` also allows `/app/inbox` and `/app/receipts`;
    - folded Plan 6 minor: notifications pass `renotify: true` with their tag;
  - `web/src/app/layout.tsx`: `viewport.themeColor` `#0a0d11`, `appleWebApp: { capable: true, title: "W3GENT", statusBarStyle: "black-translucent" }`, and the Apple touch icon;
  - `web/src/app/app/layout.tsx`: mount `InstallSupport`;
  - `web/src/components/app/AppNav.tsx`:
    - "Inbox" goes right after "Overview" and carries the unread badge (`data-testid="nav-unread"`), read from `/api/inbox`;
    - Watches no longer carries it;
  - `worker/src/watch-run.js`: the push payload keeps its alert `url` (line 29) and gains `tag: "watch-<watch id>"`; `sw.js`'s fallback URL becomes `/app/inbox`.
- Test: `web/tests/sw.test.mjs` (extend the existing one), `web/e2e/inbox.spec.ts`.

Copy (exact):
- Inbox:
  - heading "Inbox";
  - intro "What W3GENT's background agents found while you were away.";
  - sections "Waiting for you" and "Latest";
  - waiting buttons "Review" (the alert page) and "Not now" (dismiss);
  - empty state "Nothing yet. Start a watch and alerts land here.";
  - offline: "You're offline. Showing what W3GENT had at <time>." The last good answer is kept in `localStorage` under `w3g_inbox_cache` and cleared by Settings' "Forget this workspace".
- Install:
  - the "Install W3GENT" button shows only after `beforeinstallprompt`;
  - on iOS Safari when not standalone, the line "On iPhone or iPad: Share, then Add to Home Screen. Alerts need it installed there.";
  - nothing shows when already standalone.
- Offline page:
  - heading "You're offline";
  - body "W3GENT needs a connection to check sites. Your watches keep running on W3GENT's server; alerts arrive when you're back online.";
  - link "Try again" (`/app/inbox`).

- [ ] **Step 1: Write the failing tests:**
  - unit: `the service worker caches only the shell`, `it answers only /app navigations and falls back to the offline page`, `it never answers API requests`, `a notification uses renotify with its tag`, `inbox and receipts URLs are allowed, others fall back to the inbox`;
  - e2e: `the manifest is served with the exact fields and every icon loads as PNG of its size`;
  - e2e: `Chromium reports no installability errors on /app/inbox`, via CDP `Page.getInstallabilityErrors`, expecting `[]`;
  - e2e (`devices["Pixel 7"]`): `the inbox shows a waiting alert, Review opens it, Not now moves it out of Waiting`;
  - e2e (`devices["Pixel 7"]`): `offline, a reload of /app/inbox shows the offline page; the Inbox's refresh shows its last copy with the offline line`;
  - e2e: `the nav badge counts unread alerts on Inbox`.
- [ ] **Step 2: Run** `cd web && npm test` and `npx playwright test -c e2e/playwright.config.ts inbox`. Expected: FAIL.
- [ ] **Step 3: Implement.** Run `node scripts/make-icons.mjs` once and commit the PNGs.
- [ ] **Step 4: Run** all web unit tests, the inbox, watches and push e2e specs, `npx tsc --noEmit` and the lint. Expected: pass, clean.
- [ ] **Step 5: Commit** `feat(web): installable W3GENT with an offline page and one inbox`.

### Task 9: Whole-branch checks, review, deploy and evidence

**Files:**
- Create: `docs/evidence/plan-d1/` (README, ledger, smoke output, screenshots).
- Modify:
  - `docs/TESTING_GUIDE.md`: sections "Who's waiting", "Install and Inbox" and "Receipts";
  - PRIORITIES: tick items 1, 2 and 6 and the folded minors, citing `docs/evidence/plan-d1`;
  - `provider-sites/scripts/smoke-live.mjs`: add receipts/check answering `ok: false` for a made-up reference on both sites;
  - the evidence smoke also fetches production `/manifest.webmanifest` and `/offline.html`.

- [ ] **Step 1:** Run every suite: `cd worker && npm test`, `cd web && npm test && npm run e2e`, `cd provider-sites && npm test`, `npx tsc --noEmit`, and the lint over `src e2e scripts`. Everything must pass.
- [ ] **Step 2:** A fresh opus review of the whole branch, using the Review Focus list. Fix what it finds, and put the deferred minors in PRIORITIES.
- [ ] **Step 3: Deploy, in order:**
  1. `wrangler d1 migrations apply w3gent --remote` (0012);
  2. the `w3gent-api` Worker;
  3. the provider backend Workers, with `SITE_ORIGIN`;
  4. the VoltParts and Mendwell sites (preview, then promote);
  5. W3GENT web.

  Smoke before and after each step.
- [ ] **Step 4: Production checks**, by Claude in the built-in browser:
  - verify VoltParts on W3GENT: add the `w3gent-verify.txt` code to VoltParts' `public/.well-known/` and redeploy the site;
  - create a demand key and set it as `W3GENT_DEMAND_KEY` on `w3gent-voltparts-api`, using the scratchpad and deleting the copy afterwards;
  - check Who's waiting on W3GENT's site page;
  - check that the public route refuses a wrong key;
  - check the manifest and installability on production;
  - check the offline page;
  - reserve a part from an alert, see the receipt and check it valid.
- [ ] **Step 5: Owner-run checks** (recorded in the ledger as pending until the owner confirms):
  - the VoltParts admin panel shows the counts, because signing in needs the admin password;
  - install on an Android phone in Chrome, and receive a real push alert on the phone;
  - optionally, an iPhone home-screen install.
- [ ] **Step 6:** Write the evidence README, with each item mapped to its test or check. Commit `chore: deploy owner demand, inbox and receipts and record production evidence`. Then the user approves push, PR and merge.
