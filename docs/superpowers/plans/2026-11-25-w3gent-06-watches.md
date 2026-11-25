# W3GENT Plan 6: Watches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone can watch a public condition that a provider declares, such as "VoltParts' Pixel 7a battery has stock > 0".
- W3GENT checks it on a schedule, even when every W3GENT tab is closed.
- When the condition becomes true, the user gets one push notification.
- Opening the notification rechecks the condition in the browser. If it still holds, the provider's own window opens for the provider's own action. The provider's reference is kept as the outcome.
- Cancel changes nothing. A lost answer is `unknown` and is never retried.
- W3GENT's own agent can list, draft, activate and pause watches.
- The story: agents need not be chatbots. A watch is an agent that works while you're away and asks you before it acts.

**Architecture:**
- **What may be watched:** the provider's declaration (Plan 5, `watch` block on a read capability) says what may be watched.
- **The Worker:**
  - **Activation:** it re-reads the declaration and the feed, sets a baseline, and stores the watch.
  - **Every minute:** a Cron Trigger fetches each due feed once through `safeFetchText` and evaluates the conditions. It stores the value, the source revision and the source time. It creates a `watch_event` only on a false→true transition, deduplicated by watch and source revision.
  - **Pushes:** they go out from a small queue. The Worker encrypts each payload (RFC 8291 `aes128gcm`) and signs VAPID (RFC 8292, ES256), all in WebCrypto with no dependencies.
  - **Daily:** the existing daily cron also re-reads each watched site's declaration and marks a watch `withdrawn` when the provider takes the feed away.
- **The browser:**
  - The Watches page builds a draft from a declared feed, with a live preview after consent. Activating it asks for confirmation.
  - A service worker at `/sw.js` shows the notification.
  - The event page rechecks the condition in the browser, then runs the provider's follow-up action through its bridge in the provider's own window (Plan 5's `runWrite`). It records an `action_attempt`.

**Tech Stack:** As Plans 1–5. No new dependencies. A second Cron Trigger (`* * * * *`). The Web Push API, a service worker, and WebCrypto ECDH, HKDF, AES-GCM and ECDSA in the Worker.

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md`:
- §7.8 Watches (amended in Task 0);
- §7.3 (`watch`, `watch_event`, `push_subscription`, `action_attempt`);
- §7.4 (the watch specialist's actions);
- §7.5 (Watches, Settings, Docs);
- §7.9.

It builds on Plan 5: the declaration parser, capability records, `runWrite` and action attempts (ledger `docs/evidence/plan-05/ledger.md`). Requirements: H-11, H-12, H-13; HA-09, HA-10, HA-11, HA-12 (`assets/docs/W3GENT/11_…`, `13_…`). Checklist: `docs/superpowers/plans/PRIORITIES.md`, "Later plans → Plan 6", plus the minors folded in below.

## Global Constraints

- **Plans 1–5 still hold.** The branch is `feat/w3gent-watches`, cut from `main` at `519eb2d`. Commits are authored as `shaiksameer5861@gmail.com`.
- **What may be watched:** only a capability whose provider declaration has a `watch` block (Plan 5 schema), on an action whose reuse basis is `declared` and whose effect is `read`.
  - `feed_url` must be on the provider's own origin (https; loopback http only with `VERIFY_ALLOW_LOOPBACK=1`).
  - Without a declaration, the answer is the reason `not_watchable`, with the copy "This site doesn't declare any feed that can be watched."
- **The feed** is JSON of at most 262144 bytes, either an array of items or `{ items: [...], revision?, updatedAt? }`.
  - An item is the entry whose `<item_key>` equals the watch's item value.
  - Its source revision is `item.revision ?? feed.revision ?? null`.
  - Its source time is `item.updatedAt ?? feed.updatedAt ?? null`.
- **Conditions** (this release): one field of type `integer` or `number` from `safe_fields`. The ops are `gt`, `gte`, `equals`, `lte`, `lt`, shown as `>`, `>=`, `==`, `<=`, `<`. The value is a finite number.
  - The stored form is `{ field, op, value }`, a subset of `community/schemas/watch-condition.v1.schema.json`.
- **Cadence:** seconds, one of `60`, `300`, `900`, `3600`, and at least the declaration's `min_poll_interval_seconds`.
- **Baseline:** activation reads the feed once and stores the current truth as `last_match`. An alert fires only on a later false→true transition.
  - The draft says "This is already true now (<field> is <value>). You'll be alerted the next time it becomes true after being false." when it is already true.
- **Dedupe:** `watch_events` has `UNIQUE(watch_id, dedupe_key)`, where `dedupe_key = revision ?? sourceTime ?? checkedAt` as a string.
  - Repeat polls and restarts never create a second event for the same transition.
  - A true→false→true sequence creates a new event.
- **Health:** each check records `last_checked_at`, `last_ok_at`, `failures` and `last_error`.
  - **Errors back off:** the next due time is `cadence × 2^min(failures, 5)`, capped at 3600 s.
  - **A watch is `stale`** when its `last_ok_at` is older than `3 × cadence`, so W3GENT can't vouch for the current value. The UI shows the stale state and the source time separately.
- **Statuses** (exact): `active`, `paused`, `withdrawn` (the provider removed the feed or the declaration turned invalid, found by the daily recheck), and `deleted` (the row is gone).
- **Every-minute run budget** (free Workers: 50 subrequests, about 10 ms CPU):
  - at most `WATCH_FEEDS_PER_RUN` 10 distinct feeds;
  - at most `WATCH_EVALS_PER_RUN` 200 watches;
  - at most `PUSH_PER_RUN` 3 pushes.
  - Unsent pushes wait in the queue (`watch_events.pushed_at IS NULL`) for the next run, and the run stops cleanly on `subrequest_limit`.
- **Push:**
  - **Keys:** VAPID P-256. The private JWK is the Worker secret `VAPID_PRIVATE_JWK`; the public key is the var `VAPID_PUBLIC_KEY` (base64url raw, 65 bytes). The subject is `https://w3gent.vercel.app`, with no email.
  - **Encryption:** each payload is encrypted with RFC 8291 `aes128gcm` (record size 4096), a fresh ephemeral key and a fresh salt.
  - **Endpoints:** only these hosts are allowed: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, any `*.push.services.mozilla.com`, any `*.notify.windows.com`, `web.push.apple.com`, any `*.push.apple.com`. Loopback is allowed only with `VERIFY_ALLOW_LOOPBACK=1`.
  - **Storage:** subscription keys (`p256dh`, `auth`) are encrypted at rest with AES-GCM under the secret `PUSH_STORE_KEY`. A 404 or 410 from an endpoint deletes the subscription.
  - **The payload** (exact shape) is `{ title, body, url, tag }`:
    - `title`: "<provider>: <item> <field> <op> <value>";
    - `body`: "<field> is now <observed> (seen <HH:MM> UTC). Nothing is reserved; open to recheck and decide.";
    - `url`: `/app/watches/<id>/event/<eid>`;
    - `tag`: the watch id.
    - It holds no personal data.
  - **Headers:** `TTL: 3600`, `Urgency: high`, `Content-Encoding: aes128gcm`, `Authorization: vapid t=<jwt>, k=<public>`.
- **In-app notifications always:** every event appears on Watches and on the watch's page, with an unread count in the nav.
- **Email is deferred.** Sending to arbitrary addresses needs a sending domain W3GENT doesn't have (`w3gent.vercel.app` belongs to Vercel). Settings shows no email control, and Docs says email alerts aren't available. This is allowed by §9's "otherwise defer email and keep push".
- **Acting:** the event page asks consent for the feed's origin, rechecks the feed in the browser, and then shows one of two things:
  - **No longer true:** "This changed since the alert: <field> is now <value>." Nothing is offered.
  - **Still true:** a review (provider, action, inputs with the item key prefilled when the action's schema has that property, the current value), then "Continue at <provider host>". This uses `runWrite` with the follow-up action's capability record, and the page is locked after `confirmed` or `unknown`.
  - In both cases, the outcome goes to `POST /action-attempts` with `watchEventId`.
- **Limits** (Worker vars, these defaults):
  - `WS_MAX_WATCHES` 20 watches that aren't deleted;
  - `WS_WATCH_WRITES_DAY` 50;
  - `WS_PUSH_SUBS_MAX` 5;
  - `WS_PUSH_WRITES_DAY` 20.
- **New failure reasons** (exact): `not_watchable`, `invalid_watch`, `item_not_found`, `field_not_watchable`, `cadence_too_short`, `too_many_watches`, `watch_not_found`, `invalid_subscription`, `push_endpoint_not_allowed`, `push_unavailable`.
- **Activity kinds:** `watch.activated`, `watch.paused`, `watch.resumed`, `watch.deleted`, `watch.withdrawn`, `watch.matched` (watch id, field, value; no personal data), `push.subscribed`, `push.removed`.

## Review Focus

1. **A provider feed that errors or hangs** backs the watch off and marks it stale after `3 × cadence`. It never creates an event or a push from a failed read. Tested in Task 4.
2. **The same transition seen twice:** the same revision on the next poll, or a run that crashes after the event was written, gives exactly one event and one push. Tested in Task 4, and by the e2e cron replay in Task 7.
3. **A push subscription endpoint on a private or unknown host** is refused, so the Worker can't be turned into an SSRF relay. Tested in Task 2.
4. **The condition is no longer true when the user opens the alert:** "This changed since the alert", with no provider window offered. Tested in Task 7.
5. **The provider window closes without an answer:** the outcome is `unknown`, with "check with the provider", and the page offers no second attempt. Tested in Task 7.

---

### Task 0: Record the decisions in the design

**Files:** Modify `docs/superpowers/specs/2026-11-23-w3gent-design.md` §7.8.

- [ ] **Step 1:** Under §7.8, add a dated paragraph (25 Nov, Plan 6) with these decisions, as stated in Global Constraints:
  - the feed shape and the feed being on the provider's own origin;
  - the baseline at activation;
  - the stale definition (W3GENT's last good check, not the provider's update time, because a stock feed's `updatedAt` changes only when stock changes);
  - backoff;
  - the push queue and budget;
  - the VAPID subject without email;
  - email deferred;
  - the daily declaration recheck and `withdrawn`;
  - the story "agents need not be chatbots".
- [ ] **Step 2: Commit** `docs: design 7.8 watch decisions`.

### Task 1: Watch declaration, conditions and feed reading (Worker, pure)

**Files:**
- Create: `community/schemas/watch-condition.v1.schema.json`, `worker/src/watch-core.js`, `worker/tests/watch-core.test.mjs`.
- Modify:
  - `worker/src/declaration.js`: `parseWatch` takes `{ allowLoopback, providerOrigin }`. The feed must be on the provider's origin; loopback is allowed with the flag.
  - `community/schemas/capabilities.v1.schema.json`: the feed text.
  - `worker/tests/declaration.test.mjs`.
  - Plan 5 minor: the schema and the parser agree on an empty `name`/`description` (both refuse it, with `minLength: 1` in the schema) and on duplicate `embed_origins` (both refuse them).
  - `community/README.md`: the "watch" section: feed shape and condition subset.

**Interfaces:**
- Produces, in `watch-core.js`:
  - `OPS = { gt: ">", gte: ">=", equals: "==", lte: "<=", lt: "<" }`;
  - `CADENCES = [60, 300, 900, 3600]`;
  - `parseCondition(value, watchDecl) → { ok: true, condition: { field, op, value } } | { ok: false, reason: "invalid_watch" | "field_not_watchable" }`;
  - `evaluate(condition, observed: number) → boolean`;
  - `readFeedItem(text: string, itemKey: string, itemValue: string, field: string) → { ok: true, value: number, revision: string|null, sourceTime: string|null } | { ok: false, reason: "invalid_feed" | "item_not_found" | "field_missing" }`;
  - `validCadence(seconds, minPoll) → boolean`;
  - `nextDue(nowMs, cadence, failures) → iso`;
  - `isStale(lastOkAt, cadence, nowMs) → boolean`;
  - `dedupeKey({ revision, sourceTime, checkedAt }) → string`;
  - `describe(watch) → { title, condition }`, the human condition, e.g. "stock > 0".

- [ ] **Step 1: Write the failing tests** in `watch-core.test.mjs`:
  - `conditions accept the five ops on a numeric safe field only`;
  - `evaluate compares numbers exactly at the boundary` (gt/gte/equals/lte/lt with 0 and 1);
  - `readFeedItem finds the item in an items feed and in a bare array, with revision and time precedence`, using the VoltParts feed shape (items carry `revision`, the feed carries `updatedAt`);
  - `a missing item, a missing field, a non-number value or bad JSON are refused`;
  - `cadence must be one of the four and at least the provider's minimum`;
  - `backoff doubles to the cap; stale is three cadences`;
  - `the dedupe key prefers revision, then source time, then the check time`;
  - in `declaration.test.mjs`:
    - `a watch feed on another origin is refused`;
    - `a loopback feed only with allowLoopback`;
    - `the schema and parser agree on empty names and duplicate embed origins`.
- [ ] **Step 2: Run** `cd worker && node --test tests/watch-core.test.mjs tests/declaration.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** the module, the parser change, the schema files and the README section.
- [ ] **Step 4: Run** `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: watchable feeds — condition subset, feed reading, schema; declaration feeds stay on the provider's origin`.

### Task 2: Web Push from the Worker

**Files:**
- Create: `worker/src/webpush.js`, `worker/src/push.js` (routes), `worker/tests/webpush.test.mjs`, `worker/tests/push.test.mjs`.
- Modify: `worker/src/index.js`, `worker/migrations/0007_watches.sql` (created here, holding `push_subscriptions`; Task 3 adds to the same file before it is applied anywhere), `worker/tests/helpers.mjs`, and `worker/src/sites.js` (forgetting the workspace removes its subscriptions).

**Interfaces:**
- **Produces, in `webpush.js`:**
  - `encryptPayload(plaintext: Uint8Array, { p256dh: base64url, auth: base64url }, { salt?, ephemeralKeyPair? }) → Promise<Uint8Array>`, following the RFC 8291 header layout `salt(16) | rs(4) | idlen(1) | keyid(65) | ciphertext`;
  - `vapidAuthorization(endpoint, { publicKey, privateJwk, subject, expSeconds = 43200 }) → Promise<string>`, the header value `vapid t=…, k=…`;
  - `allowedEndpoint(url, { allowLoopback }) → boolean`;
  - `sendPush(sub, payloadObject, env, { fetchImpl }) → Promise<{ ok, status, gone }>`.
- **Migration** `push_subscriptions(id TEXT PRIMARY KEY, workspace_id, endpoint_hash TEXT UNIQUE, endpoint_enc, keys_enc, created_at, last_ok_at)`. The endpoint is stored encrypted (it is a capability URL), and `endpoint_hash` is its SHA-256.
- **Routes:**
  - public `GET /push/key` returns `{ ok, publicKey }`, or 503 `push_unavailable` when the secrets aren't set;
  - `POST /push/subscriptions` with body `{ endpoint, keys: { p256dh, auth } }` returns `{ ok, subscription: { id } }`, or 400 `invalid_subscription`, 422 `push_endpoint_not_allowed`, 409 (more than the maximum), 429;
  - `DELETE /push/subscriptions/:id` returns `{ ok }`;
  - `GET /push/subscriptions` returns `{ ok, subscriptions: [{ id, host, createdAt, lastOkAt }] }`, showing the host only;
  - `POST /push/test` sends "W3GENT notifications are on." to this workspace's subscriptions and returns `{ ok, sent, failed }`.

- [ ] **Step 1: Write the failing tests:**
  - `webpush.test.mjs`:
    - `encryptPayload reproduces the RFC 8291 Appendix A example`, using its fixed salt, sender key pair, receiver keys and plaintext "When I grow up, I want to be a watermelon"; the output equals the RFC's base64url message byte for byte;
    - `a round trip decrypts with the receiver's private key` (the decrypt helper lives in the test);
    - `the VAPID JWT is ES256, aud is the endpoint origin, exp ≤ 24 h, sub is https://w3gent.vercel.app, and it verifies with the public key`;
    - `endpoints: only the push services are allowed; private, loopback without the flag, http, credentials and unknown hosts are refused`;
    - `sendPush sends the headers, and 404/410 mark the subscription gone`.
  - `push.test.mjs`:
    - `subscribing stores the endpoint and keys encrypted, never in plain text` (scan the row);
    - `a bad endpoint host is push_endpoint_not_allowed`;
    - `subscriptions are per workspace and capped`;
    - `the key route is public and 503 without secrets`;
    - `forgetting the workspace removes its subscriptions`.
- [ ] **Step 2: Run** `cd worker && node --test tests/webpush.test.mjs tests/push.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Encrypting at rest uses an AES-GCM key from SHA-256 of `PUSH_STORE_KEY`, with a random 12-byte IV per value stored as `iv.ct` in base64url.
- [ ] **Step 4: Run** `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): Web Push — RFC 8291 encryption, VAPID, allowlisted endpoints, subscriptions encrypted at rest`.

### Task 3: Watches API (Worker)

**Files:**
- Create: `worker/src/watches.js`, `worker/tests/watches.test.mjs`.
- Modify:
  - `worker/migrations/0007_watches.sql`;
  - `worker/src/index.js`;
  - `worker/src/shares.js`: `POST /action-attempts` also accepts `watchEventId`;
  - `worker/src/sites.js`: removing a site deletes its watches; forgetting the workspace deletes all of them;
  - `worker/tests/shares.test.mjs`.

**Interfaces:**
- Consumes: Task 1, `fetchDeclaration`/`reuseFor`, capability records, `safeFetchText`.
- **Produces:**
  - **Migration** (added to `0007`):
    - `watches(id PRIMARY KEY 'wat_'+12hex, workspace_id, site_id, capability_id, origin, provider_name, action_name, followup_action, feed_url, item_key, item_value, field, op, value REAL, cadence INTEGER, status, last_match INTEGER, last_value REAL, last_revision, last_source_time, last_checked_at, last_ok_at, failures INTEGER DEFAULT 0, last_error, due_at, created_at)`, indexed on `(status, due_at)` and `workspace_id`;
    - `watch_events(id PRIMARY KEY 'wev_'+12hex, watch_id, workspace_id, observed REAL, revision, source_time, dedupe_key, created_at, pushed_at, seen_at, UNIQUE(watch_id, dedupe_key))`;
    - `ALTER TABLE action_attempts ADD COLUMN watch_event_id TEXT`.
  - **Routes** (workspace-scoped):
    - `POST /watches/draft` with body `{ capabilityId, itemValue, field, op, value, cadence }`:
      - the Worker re-reads the declaration and the feed;
      - it returns `{ ok, draft: { provider, item, field, op, value, cadence, current: { value, revision, sourceTime }, trueNow, followupAction, describe } }`;
      - errors are the reasons above. A draft changes nothing.
    - `POST /watches`: the same body. The Worker re-validates exactly as the draft and stores the baseline. It returns `{ ok, watch: Watch }`; limits apply.
    - `GET /watches` returns `{ ok, watches: Watch[], unread: number }`.
    - `GET /watches/:id` returns `{ ok, watch, events: Event[] }`, with the 50 latest events.
    - `POST /watches/:id/(pause|resume)` and `DELETE /watches/:id`. Resume sets `due_at` to now.
    - `POST /watches/:id/events/:eid/seen`.
  - **`Watch`** = `{ id, siteId, capabilityId, provider: { name, origin }, actionName, followupAction, feedUrl, itemKey, itemValue, field, op, value, cadence, status, lastMatch, lastValue, lastRevision, lastSourceTime, lastCheckedAt, lastOkAt, failures, lastError, stale, dueAt, createdAt, describe }`.
  - **`Event`** = `{ id, watchId, observed, revision, sourceTime, createdAt, pushedAt, seenAt }`.
  - **`POST /action-attempts`** also takes `{ watchEventId, status, providerReference?, summary? }` (exactly one of `shareToken` or `watchEventId`). The event must belong to this workspace.

- [ ] **Step 1: Write the failing tests** in `watches.test.mjs`, with a stubbed declaration and feed and the VoltParts example declaration:
  - `a draft reads the feed and says whether it is true now, and changes nothing`;
  - `activation stores the baseline and never alerts for a condition already true`;
  - `no watch block, an undeclared capability, an unknown item, a non-numeric field or a too-short cadence are refused with their reasons`;
  - `the feed URL comes from the declaration, never from the request` (a `feedUrl` in the body is ignored);
  - `pause, resume, delete and seen; another workspace gets 404`;
  - `limits apply`;
  - `removing the site or forgetting the workspace deletes watches and events`.

  In `shares.test.mjs`: `an attempt can reference this workspace's watch event, not another's`.
- [ ] **Step 2: Run** `cd worker && node --test tests/watches.test.mjs tests/shares.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): watches — drafts from declared feeds, baseline at activation, pause/resume/delete, events`.

### Task 4: Checking every minute, the push queue and the daily recheck

**Files:**
- Create: `worker/src/watch-run.js`, `worker/tests/watch-run.test.mjs`.
- Modify:
  - `worker/src/index.js`: `scheduled` dispatches on `event.cron`;
  - `worker/wrangler.toml`: `crons = ["17 3 * * *", "* * * * *"]`, and vars `VAPID_PUBLIC_KEY` (set in Task 9), `WATCH_FEEDS_PER_RUN`, `WATCH_EVALS_PER_RUN`, `PUSH_PER_RUN`;
  - `worker/src/listings.js`: Plan 4 minor, a listing hidden for its proof being gone is deleted after 30 days.

**Interfaces:**
- **`runWatches(db, env, nowIso, { fetchImpl }) → Promise<{ checked, events, pushed, stoppedAt?: "subrequest_limit"|"cpu_budget" }>`:**
  1. Select active watches due (`due_at <= now`) by `due_at`, up to `WATCH_EVALS_PER_RUN`.
  2. Fetch each distinct `feed_url` once, up to `WATCH_FEEDS_PER_RUN`. Watches whose feed wasn't fetched this run stay due.
  3. **On success:** store `last_value`, `last_revision`, `last_source_time`, `last_checked_at`, `last_ok_at`, `failures = 0`, `due_at = now + cadence`.
     - A false→true transition inserts an event with `INSERT OR IGNORE` on the dedupe key, then records the activity `watch.matched`.
     - Then `last_match` is set to the current truth.
  4. **On failure** (fetch, feed or item): `failures + 1`, `last_error` (a reason code), `due_at = nextDue(...)`, and no event.
  5. Send up to `PUSH_PER_RUN` queued events (`pushed_at IS NULL`, oldest first) to every subscription of that workspace.
     - `pushed_at` is set once at least one send returns 2xx, or when the workspace has no subscription. An in-app event needs no push.
     - A subscription that is gone is deleted.
- **`recheckWatchDeclarations(db, env, nowIso, { limit = 6 }) → Promise<number>`:** marks a watch `withdrawn` when its site's declaration no longer declares that watch (or turned invalid), and records `watch.withdrawn`. A transient failure changes nothing.
- **`scheduled(event, env, ctx)`:** `* * * * *` runs `runWatches`; `17 3 * * *` runs `recheckListings`, `recheckWatchDeclarations` and the expiry of hidden listings.

- [ ] **Step 1: Write the failing tests** in `watch-run.test.mjs`, with a scripted feed, subscriptions and a fake push endpoint:
  - `a false→true transition makes exactly one event and one push; the same revision next run makes none`;
  - `a crash after the event is written doesn't duplicate it on the next run` (simulate by throwing in the push step once);
  - `true→false→true makes a second event`;
  - `each feed is fetched once per run however many watches share it`;
  - `a failing or hanging feed backs off, records the error, makes no event, and turns stale after three cadences`;
  - `the push payload holds the exact title, body, url and tag, and nothing personal` (decrypt it with the test helper);
  - `pushes beyond PUSH_PER_RUN wait for the next run`;
  - `a subscription answering 410 is deleted`;
  - `paused, withdrawn and not-yet-due watches are not checked`;
  - `the daily recheck withdraws a watch whose feed the provider removed and keeps it on a timeout`;
  - `scheduled dispatches by cron`.

  In `listings.test.mjs`: `a hidden listing whose proof is gone is deleted after 30 days`.
- [ ] **Step 2: Run** `cd worker && node --test tests/watch-run.test.mjs tests/listings.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` in `worker`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(worker): every-minute watch checks with dedupe, backoff and a push queue; daily declaration recheck`.

### Task 5: Push in the browser (web)

**Files:**
- Create:
  - `web/public/sw.js`: the service worker, with `push` and `notificationclick` handlers and a pure `notificationFrom(data)`;
  - `web/src/lib/agentic/push-client.js` (+ `.d.ts`);
  - `web/tests/push-client.test.mjs`, `web/tests/sw.test.mjs`.
- Modify:
  - `web/src/server/backend.js`: routes;
  - `web/src/server/security-headers.js`: `/sw.js` gets `Cache-Control: no-cache` and `Service-Worker-Allowed: /`. Plan 5 minor: `buildCsp` defaults to `scope: "page"`, and the middleware passes the scope explicitly;
  - `web/src/middleware.ts`: the matcher skips `sw.js`;
  - `web/src/app/app/settings/page.tsx`: a "Notifications" section;
  - `web/tests/backend.test.mjs`, `web/tests/csp-scope.test.mjs`.

**Interfaces:**
- **`push-client.js`:**
  - `pushSupport(win) → "supported" | "unsupported" | "denied"`;
  - `subscribe({ win, fetchImpl }) → Promise<{ ok: true, id } | { ok: false, reason }>`. It registers `/sw.js`, asks permission inside a click, subscribes with `applicationServerKey` from `GET /api/push/key`, and posts the subscription;
  - `unsubscribe(...)`;
  - `urlBase64ToUint8Array(s)`.
- **`sw.js`:**
  - `push` shows `notificationFrom(event.data.json())`;
  - `notificationclick` focuses or opens `data.url`, only when the URL is same-origin and starts with `/app/watches/`.
- **Settings "Notifications":**
  - the state (on in this browser / off / blocked by the browser / not supported);
  - "Turn on notifications", "Send a test notification" and "Turn off";
  - the line "Email alerts aren't available yet."

- [ ] **Step 1: Write the failing tests:**
  - `push-client.test.mjs` (fakes for `navigator.serviceWorker`, `Notification`, `PushManager`):
    - `subscribe asks permission, uses the server key and posts the subscription`;
    - `a denied permission posts nothing`;
    - `urlBase64ToUint8Array decodes`.
  - `sw.test.mjs` (load `public/sw.js` in a `vm` with a fake `self`):
    - `a push shows the payload's title and body with the watch tag`;
    - `a click opens only same-origin watch URLs`.
  - `backend.test.mjs`: `push and watch routes need the workspace; the key is public`.
  - `csp-scope.test.mjs`: `buildCsp without a scope is the page scope`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` in `web`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(web): push notifications — service worker, subscribe from Settings, test notification`.

### Task 6: The Watches page

**Files:**
- Create: `web/src/app/app/watches/page.tsx`, `web/src/app/app/watches/[id]/page.tsx`, `web/src/components/app/WatchComposer.tsx`, `web/src/components/app/WatchCard.tsx`, `web/src/lib/agentic/watch-preview.js` (+ `.d.ts`), `web/tests/watch-preview.test.mjs`.
- Modify:
  - `web/src/components/app/AppNav.tsx`: "Watches" after "Capabilities", with the unread count;
  - `web/src/app/app/page.tsx`: the Overview copy no longer says watches are being built;
  - `web/src/components/app/CapabilityList.tsx`: "Watch this" on a capability with a declared feed, which opens the composer;
  - `web/src/app/app/docs/page.tsx`: sections `#watches` "Watches: agents need not be chatbots" and `#watchable` "Making a feed watchable";
  - `web/tests/preload.test.mjs` (the Overview copy);
  - fixtures `web/e2e/fixtures/sites/shop/`: the `get_stock` declaration gains `watch: { feed_url: "http://127.0.0.1:8802/api/stock.json", item_key: "sku", safe_fields: [{ name: "stock", type: "integer" }], min_poll_interval_seconds: 60, followup_action: "reserve_item" }`. `web/e2e/fixture-sites.mjs` serves `/api/stock.json` (`{ items: [{ sku: "BAT-1", stock: N, revision: R }], updatedAt }`), and `GET /__stock?n=&rev=` sets it.
  - `web/e2e/watches.spec.ts`.

**Interfaces:**
- Consumes: Task 3 routes; the capability's `watch` from Plan 5; `useConsent`.
- **Produces:**
  - `previewFeed(watchDecl, { ask, fetchImpl }) → Promise<{ ok: true, items: Array<{ key, values: Record<field, number|string|boolean> }> } | { ok: false, reason: "consent_denied" | "feed_unavailable" | "invalid_feed" }>`. It runs in the browser after consent for the feed's origin and lists at most 200 items with their safe fields, for picking an item.
  - **`WatchComposer`:**
    - pick the item from the preview, the numeric field, the op, the value and the cadence (choices filtered by the provider's minimum);
    - "Preview" calls `POST /api/watches/draft` and shows the draft: what is monitored, the current value, true now or not, and which action will be offered on a match;
    - "Activate watch" asks for confirmation, then posts.
  - **`WatchCard`:** the condition, provider, item, status, last value, last checked, source time, a stale label, the last error in plain words, and Pause/Resume/Delete (Delete asks to confirm).
  - **The watch page `/app/watches/[id]`:** the history of events, each linking to its event page, marked seen when opened.

- [ ] **Step 1: Write the failing tests** in `watch-preview.test.mjs`:
  - `the preview asks consent before fetching and lists items with safe fields only`;
  - `a declined card fetches nothing`;
  - `a non-JSON or oversized feed is invalid_feed`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the module, the components, the pages, the nav, Overview, CapabilityList and Docs.
- [ ] **Step 4: Write the e2e test** `a developer watches a part from a declared feed`:
  1. import `shop` and read its capabilities;
  2. "Watch this" on `get_stock`, then pick BAT-1 / stock / `>` / 0 with the stock set to 0;
  3. Preview shows "not true now";
  4. Activate and confirm;
  5. the watch shows `active`, last value 0 and "last checked".
- [ ] **Step 5: Run** that test, then the full e2e suite. Expected: all pass.
- [ ] **Step 6: Commit** `feat(web): watches page — drafts from declared feeds with a live preview, activation, history`.

### Task 7: The alert → recheck → provider window path, and the closed-tab e2e

**Files:**
- Create: `web/src/app/app/watches/[id]/event/[eid]/page.tsx`, `web/src/components/app/WatchEventAct.tsx`, `web/src/lib/agentic/watch-act.js` (+ `.d.ts`), `web/tests/watch-act.test.mjs`.
- Modify:
  - `web/e2e/start-worker.mjs`:
    - start `wrangler dev` with `--test-scheduled`;
    - generate test-only VAPID and push-store keys into `.dev.vars` at startup (never committed);
    - set `PUSH_PER_RUN=10`.
  - `web/e2e/fixture-sites.mjs`: a stub push service on port `8805`. `POST /push/<id>` logs the request, and `GET /__pushes` returns the log.
  - `web/e2e/watches.spec.ts`.

**Interfaces:**
- Consumes: Task 3 (watch, event, attempts), Plan 5's `runWrite` / `viewerFields` / `collectArgs`, the follow-up capability record (`capabilities` where `actionName === watch.followupAction` on the same site).
- **Produces:**
  - `recheck(watch, { ask, fetchImpl }) → Promise<{ ok: true, value, trueNow, sourceTime } | { ok: false, reason }>`, which reuses the item logic (a browser copy of `readFeedItem` in `watch-act.js`, tested to match the Worker's on the same fixtures);
  - `prefillArgs(followupSchema, watch) → Record<string, string>`, which sets the property named `watch.itemKey` to `watch.itemValue` when the schema has it.
  - **`WatchEventAct`** shows:
    - the alert's evidence (observed value, source time, when);
    - the recheck, after the consent card;
    - "This changed since the alert: <field> is now <value>." when it no longer holds, with no action;
    - otherwise the review, "Continue at <host>", and the outcome copy as on embeds.
    - It posts the attempt with `watchEventId` (and posts nothing extra for a cancel beyond the attempt), is locked after `confirmed`/`unknown`, and marks the event seen.

- [ ] **Step 1: Write the failing tests** in `watch-act.test.mjs`:
  - `recheck asks consent and evaluates the live value`;
  - `the browser and Worker read the same item from the same feeds` (import `worker/src/watch-core.js` in the test);
  - `prefill sets only the item key the action declares`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Write the e2e tests** in `watches.spec.ts`. Subscriptions are registered through `page.request`, with an endpoint on the stub push service and keys the test generates.
  - `closed tab: one push for a change, none on a replay, and the alert leads to the provider's window`:
    1. activate a watch on BAT-1 with `stock > 0` while the stock is 0;
    2. close the page;
    3. set the stock to 3 at revision 7;
    4. trigger the cron (`GET http://127.0.0.1:8788/__scheduled?cron=*+*+*+*+*`);
    5. the stub received exactly one push, and the test decrypts it to the exact title and body;
    6. trigger the cron again, and there is still one;
    7. open a new page at the push's `url`, allow the consent card, and see the current value 3;
    8. "Continue at 127.0.0.1:8802" opens the shop's window; Confirm shows "SHOP-0001";
    9. `GET /api/watches/<id>` shows the event, and the attempt is stored as `confirmed`.
  - `the alert says it changed and offers nothing when the stock is gone again`: set the stock to 0 before opening the event page.
  - `cancel stores the cancel and nothing else; a window closed without an answer is unknown and can't be retried`.
  - `an erroring feed shows stale after three cadences` (set the fixture to return 503 and advance with repeated cron calls; the test sets a 60 s cadence and checks the backoff fields via the API).
- [ ] **Step 5: Run** that file, then the full e2e suite. Expected: all pass.
- [ ] **Step 6: Commit** `feat: watch alerts — recheck in the browser, then the provider's own window; closed-tab e2e with real encrypted pushes`.

### Task 8: W3GENT's agent works with watches

**Files:**
- Modify: `web/public/site-actions.js`, `web/agent/agent-manifest.template.json`, `web/public/w3gent.hocon` (`watch_specialist`), `web/e2e/stub-router.mjs`, `web/tests/site-actions.test.mjs`, `web/tests/conformance.test.mjs`, `web/e2e/watches.spec.ts`.

**Interfaces:**
- `list_watches()` (read) returns `{ ok, watches: [{ id, describe, provider, status, lastValue, lastCheckedAt, stale, events }] }`.
- `prepare_watch({ capabilityId, itemValue, field, op, value, cadence })` (read; it calls `POST /api/watches/draft`) returns `{ ok, draft }`.
- `activate_watch({ same })` (irreversible) returns `{ ok, watch: { id, status, describe } }`.
- `pause_watch({ watchId })` (irreversible) returns `{ ok, watch: { id, status } }`.
- **`watch_specialist` instructions:**
  - list with `website_list_watches`;
  - draft with `website_prepare_watch` and show what is monitored, the current value and the follow-up action;
  - activate or pause only when the user asks (W3GENT asks the user to confirm);
  - a match is never a reservation, and acting happens from the alert in the provider's own window;
  - never claim a watch or alert exists unless a tool returned it.

- [ ] **Step 1: Write the failing tests:**
  - `site-actions.test.mjs`:
    - `list_watches returns summaries`;
    - `prepare_watch only reads`;
    - `activate_watch and pause_watch are irreversible`;
    - `bad ids are refused before any request`.
  - `conformance.test.mjs`: `agentTools` has the four actions, and the specialist uses them and no longer says watches aren't available.
  - e2e: `the agent drafts a watch and activates it only after confirmation`, with a stub-router `watch-test` rule.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` in `web`, then the full e2e suite. Expected: all pass.
- [ ] **Step 5: Commit** `feat: W3GENT's agent lists, drafts, activates and pauses watches with confirmation`.

### Task 9: Deploy and evidence

**Files:**
- Create: `docs/evidence/plan-06/README.md`, `ledger.md`, `smoke-live.txt`, screenshots.
- Modify:
  - `web/scripts/smoke-live.mjs`: `/api/push/key 200 with a 65-byte key`, `/sw.js 200 no-cache`;
  - `TRACK_H_STATUS.md` (H-11–H-13, HA-09–HA-12; G3 passed when evidenced; G4 partial);
  - `docs/superpowers/plans/PRIORITIES.md`.

- [ ] **Step 1:** Generate a VAPID P-256 key pair and a push-store key locally with Node's WebCrypto, in the scratchpad, never in the repo.
  - Set `VAPID_PRIVATE_JWK` and `PUSH_STORE_KEY` with `npx wrangler secret put`.
  - Put the public key in `wrangler.toml` `VAPID_PUBLIC_KEY`.
  - Delete the scratch files.
- [ ] **Step 2:** Run `cd worker && npx wrangler d1 migrations apply w3gent --remote`, then `npx wrangler deploy`. Expected: `0007_watches.sql` applied, and both crons are listed.
- [ ] **Step 3:** Run `cd web && npx vercel deploy --prod`, then `node scripts/smoke-live.mjs`. Expected: all pass.
- [ ] **Step 4:** On production, in the built-in browser:
  1. on Capabilities, VoltParts' `get_part_availability` shows "Watch this";
  2. draft `BAT-PXL7A-01 stock >= <current + 1>`; Preview shows the real current value and "not true now"; Activate;
  3. after two minutes the watch shows "last checked" and the source time (screenshot);
  4. the agent lists the watch.
  - Push permission isn't available in the pane, so delivery is owner-run.
- [ ] **Step 5: Owner-run check** (written in the README):
  1. in your own Chrome, Settings → "Turn on notifications" → "Send a test notification";
  2. watch a VoltParts part with a condition just above its stock;
  3. close every W3GENT tab;
  4. in VoltParts `/admin`, add stock;
  5. within about two minutes, exactly one notification;
  6. open it, see the recheck, then "Continue at voltparts-agentic.vercel.app" → VoltParts' window → Confirm (a demo reservation) or Cancel.
- [ ] **Step 6:** Write the README and ledger. Tick Plan 6 and the folded minors in `PRIORITIES.md`, update `TRACK_H_STATUS.md`, and then commit `chore: deploy watches and record production evidence`.

## Minors folded in (from PRIORITIES)

| Minor | Task |
|---|---|
| Plan 5: the schema and the parser disagree on an empty name/description and on duplicate `embed_origins` | 1 |
| Plan 5: `buildCsp` defaults to the permissive scope | 5 |
| Plan 5: test gap — the unknown write outcome had a single e2e test | 7 (a second path) |
| Plan 4: hidden listings never expire | 4 |

The other minors don't touch this plan's code and stay for the plan that does, or Plan 8.
