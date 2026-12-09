# W3GENT Events Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Serve MCP Events (`io.modelcontextprotocol/events`, SEP-3415) on W3GENT's `/mcp`:
- poll with no sign-in;
- webhooks for callers signed in with an API key or with OAuth approved by the browser workspace;
- events built from the feeds sites declared, only while someone is listening.

**Architecture:**
- The Worker's every-minute run fetches the declared feeds that someone is listening to. It compares their safe fields with the last copy and appends `item.added`, `item.changed` and `item.removed` rows to one shared log per feed.
- `events/poll` reads that log from a signed cursor.
- Webhook subscriptions get filtered rows queued and sent with Standard Webhooks signatures.
- OAuth and API keys only identify a workspace. The approve page uses the existing workspace cookie.

**Tech Stack:** Cloudflare Worker (plain JS, `node --test`), D1, Next.js on Vercel (`web/`), Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-09-w3gent-events-design.md`

## Global Constraints

- Events methods exist only on protocol `2026-07-28`. The 2025 revisions answer `-32601 Method not found`.
- Push (`events/stream`) is refused with the SEP's "not supported" error. It is not built.
- Feeds come only from verified sites' `w3gent.json` capabilities with `watch`. Never from `source='woocommerce'` shops, blocked sites or ops-hidden sites.
- A feed is never fetched more often than its `min_poll_interval_seconds`. It is fetched only while someone is listening: a poll in the last 15 minutes, or an active subscription.
- Event `data` carries only declared `safe_fields`. `previous` holds only fields that changed. Nothing about a workspace or person.
- Log retention is 7 days. Subscriptions expire after 30 days unless renewed. Unused OAuth clients are pruned after 7 days.
- Webhook URL: `https://` only, never followed through a redirect, checked by `unsafeHost`. The secret must match `^whsec_[A-Za-z0-9+/=]{32,88}$` (24–64 bytes base64) and is stored sealed (AES-GCM, like push keys).
- Webhooks are signed with Standard Webhooks: headers `webhook-id` (= event id), `webhook-timestamp`, `webhook-signature: v1,<base64 HMAC-SHA256 of "id.timestamp.body">`, and `X-MCP-Subscription-Id`.
- API keys are `w3k_` plus 32 random bytes base64url, shown once, at most 5 per workspace, stored as SHA-256 only.
- OAuth:
  - PKCE S256 only, with public clients only.
  - Access tokens last 1 hour and refresh tokens 30 days, rotated on each use. Only hashes are stored.
  - The only scope is `events`.
- Limits: at most 10 subscriptions per workspace, and 1 per (workspace, url, name, params). A poll returns at most 50 events. `nextPollMs = max(60000, min_poll*1000)`.
- Caps per run come from environment variables: `EVENT_FEEDS_PER_RUN` (default 10) and `WEBHOOKS_PER_RUN` (default 20).
- Plan-wide rules:
  - no D1 write per poll except `listen_until`, at most once a minute per feed;
  - no IP or IP hash is stored;
  - never edit copied runtime files;
  - never commit secrets or `worker/.dev.vars`;
  - run `npm test` from the root before each commit.

## Review Focus

1. **A feed that shrinks to zero items or returns an error page.** Expect no `item.removed` storm: a failed or unparseable fetch emits nothing and backs off. Removal only counts on a fetch that parsed cleanly. → Task 2.
2. **Two overlapping every-minute runs on the same feed.** Expect no duplicate events and no `seq` gaps: claim the feed with `due_at` before fetching, and make `seq` unique per feed. → Task 2.
3. **A cursor from another feed or event name, or from before a log reset.** Expect `truncated: true` with a fresh cursor, never another feed's events. → Task 3.
4. **A webhook receiver that is slow, answers 3xx, or keeps answering 500.** Expect a 5-second timeout and a 3xx counted as a failure. Retries stop after 24 hours, and the queue never blocks other subscriptions. → Task 6.
5. **A revoked key or OAuth connection, or a refresh token used twice.** Expect its subscriptions ended at once. The reused refresh token revokes the whole connection (theft signal). → Tasks 4, 5.

---

### Task 1: Schema and the pure core

**Files:**
- Create: `worker/migrations/0020_events.sql`
- Create: `worker/src/events-core.js`
- Test: `worker/tests/events-core.test.mjs`

**Interfaces:**
- Produces:
  - `itemSnapshot(item, safeFields) -> { values: object, hash: string }`, async; the hash is SHA-256 hex of JCS(values).
  - `diffFeed(prev: Map<key,{values,hash}>, next: Map<key,{values,hash}>) -> Array<{kind, key, values, previous}>`.
  - `conditionMatches(cond, ev) -> boolean`.
  - `signCursor(env, feedId, seq) -> string` and `readCursor(env, cursor) -> {feedId, seq} | null`.
  - `eventTypeName(siteOrigin, actionName) -> string`.
- Tables in 0020:
  - `event_feeds(id, site_id, capability_id, origin, action_name, feed_url, item_key, safe_fields_json, min_poll, declaration_sha256, listen_until, due_at, failures, last_ok_at, last_error, baseline_done, next_seq, created_at)`. Unique (site_id, capability_id).
  - `event_items(feed_id, item_key, hash, values_json, PRIMARY KEY(feed_id,item_key))`.
  - `feed_events(feed_id, seq, event_id UNIQUE, kind, item_key, data_json, created_at, PRIMARY KEY(feed_id,seq))`.
  - `event_credentials(id, workspace_id, kind CHECK IN ('key','oauth'), name, token_hash UNIQUE, refresh_hash UNIQUE, client_id, expires_at, refresh_expires_at, created_at, last_used_day, revoked_at)`.
  - `oauth_clients(id, name, redirect_uris_json, created_at, last_used_at)`.
  - `oauth_codes(code_hash PRIMARY KEY, client_id, workspace_id, redirect_uri, challenge, expires_at)`.
  - `event_subscriptions(id, workspace_id, credential_id, feed_id, name, params_json, url_enc, url_hash, secret_enc, created_at, expires_at, last_result, last_at, ended_reason)`. Unique (workspace_id, url_hash, name, params_json).
  - `webhook_deliveries(subscription_id, feed_id, seq, attempts, next_at, claimed_at, done_at, PRIMARY KEY(subscription_id, seq))`.

- [ ] **Step 1: Write failing tests** in `events-core.test.mjs`:
  - `diffFeed` gives `item.added` for a new key, `item.changed` with only the changed field in `previous`, `item.removed` for a missing key, and `[]` for identical maps.
  - `conditionMatches({field:"stock",op:"gt",value:0}, {kind:"item.changed", values:{stock:3}, previous:{stock:0}})` is true. With `previous:{}` and old values `{stock:2}` it is false (already true before).
  - `item.added` with `stock:3` matches. `item.removed` never matches.
  - `readCursor(env, signCursor(env,"ef_1",7))` deep-equals `{feedId:"ef_1",seq:7}`. A cursor with one character changed gives `null`. A cursor signed with another `EVENTS_CURSOR_KEY` gives `null`.
  - `itemSnapshot` ignores fields outside `safeFields` (adding `secret:1` doesn't change the hash).
- [ ] **Step 2:** Run `node --test worker/tests/events-core.test.mjs`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement.**
  - `conditionMatches` reuses `evaluate` from `watch-core.js`. Old values are `{...ev.values, ...ev.previous}`, so the event passed in carries the full new `values` and the changed `previous`.
  - The cursor is `base64url(feedId:seq) + "." + hmac(EVENTS_CURSOR_KEY, that)`, checked with `safeEqual`.
  - `eventTypeName` gives `w3gent.<hostname>.<action_name>`.
  - The migration includes the indexes `event_feeds(listen_until, due_at)`, `webhook_deliveries(done_at, next_at)` and `event_subscriptions(feed_id)`.
- [ ] **Step 4:** Run the test again. Expected: PASS. Apply the migration locally (`npx wrangler d1 migrations apply DB --local` in `worker/`). Expected: 0020 applied.
- [ ] **Step 5:** Commit `feat(events): schema and pure core`.

### Task 2: The feed run

**Files:**
- Create: `worker/src/events-run.js`
- Modify:
  - `worker/src/index.js` scheduled handler: call `runEventFeeds` in the `* * * * *` branch and `pruneEvents` in the daily `17 3 * * *` branch;
  - `worker/src/watch-run.js` `recheckWatchDeclarations`: call `endFeedsForSite` when a site's declaration fails.
- Test: `worker/tests/events-run.test.mjs`

**Interfaces:**
- Consumes: Task 1; `fetchFeed(url, env, {fetchImpl})` and `indexFeed(text, itemKey)` from the watch engine.
- Produces:
  - `ensureEventFeed(db, siteId, capabilityId, now) -> feedRow | null`. It returns null for unverified, blocked or hidden sites, shop sources and capabilities without `watch`.
  - `listen(db, feedId, now)`: sets `listen_until = now + 15 min` only when the stored value is less than `now + 14 min`, so there is at most one write a minute.
  - `runEventFeeds(db, env, now, {fetchImpl}) -> number`, the count of feeds fetched.
  - `endFeedsForSite(db, siteId, now, reason)`.
  - `pruneEvents(db, now)`.

- [ ] **Step 1: Write failing tests** with a loopback feed, following `tests/watch-run.test.mjs`:
  - The first run records the baseline and writes 0 `feed_events`.
  - After a stock change, the next due run writes one `item.changed` with `seq=1`.
  - A feed not listened to (`listen_until` in the past, no subscription) isn't fetched (fetch spy count 0).
  - A feed with `min_poll=300` checked at t and t+60 s is fetched once.
  - **Review Focus 1:** a fetch answering 500, a non-JSON body, or `{"items":[]}` after a failure writes no events and raises `failures`. An empty list that parses cleanly writes `item.removed` for each item.
  - **Review Focus 2:** two `runEventFeeds` started together on one due feed give exactly one event row and `next_seq` incremented once.
  - `endFeedsForSite` sets `ended_reason` on the site's subscriptions (`declaration_failed`, `site_blocked` or `site_hidden`), deletes their pending deliveries, and stops fetching the feed. Ended subscriptions are never delivered to, and Settings shows them as "Ended: <reason>" for 7 days before pruning.
  - `pruneEvents` deletes `feed_events` older than 7 days, finished deliveries older than 7 days, expired subscriptions and unused OAuth clients older than 7 days.
  - A feed with no changes writes only `due_at`, `last_ok_at` and `failures` (count D1 writes with the stub).
- [ ] **Step 2:** Run `node --test worker/tests/events-run.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Claim: `UPDATE event_feeds SET due_at=? WHERE id=? AND due_at<=?`. Proceed only if `changes===1`.
  - Due when `due_at<=now` and (`listen_until>now` or a subscription exists).
  - Next due is `nextDue(nowMs, min_poll, failures)`.
  - In one `db.batch`, write the events (`seq = next_seq + i`), the `event_items` upserts and deletes, `next_seq`, and a `webhook_deliveries` row for each active subscription whose filter (Task 6's `subscriptionMatches`) passes.
  - Event ids are `fev_` plus 8 random bytes hex.
  - `data_json` is the design's `data` object, with `verify` = `https://w3gent.vercel.app/app/s/<site_id>`.
- [ ] **Step 4:** Run the test again, then `npm test` from the root. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): fetch listened feeds and log changes`.

### Task 3: `events/list` and `events/poll` on `/mcp`

**Files:**
- Create: `worker/src/events-mcp.js`
- Modify:
  - `worker/src/mcp.js`, `modern()`: route `events/*` to `handleEvents`; add `events: {}` (the extension key per the SEP) to `server/discover` capabilities;
  - `worker/wrangler.toml`: add `[[ratelimits]]` binding `EVENTS_POLL_LIMIT`, `simple = { limit = 30, period = 60 }`.
- Test: `worker/tests/events-mcp.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–2; `ctx` from `agent-routes.js` (`ctx.db`, `ctx.env`, `ctx.ip`); `principal` from Task 4 (null here).
- Produces:
  - `handleEvents(method, params, ctx, principal) -> {result} | {error:{code,message}}`.
  - `listEventTypes(db, siteFilter) -> Array<{name,title,description,paramsSchema}>`.
  - `filterEvents(rows, params) -> rows`, the `kinds`, `item` and `condition` filter, shared with Task 6.

- [ ] **Step 1: Write failing tests**, using `modern()` from `tests/mcp.test.mjs`:
  - `events/list` returns one type per verified watchable capability, none for a shop source or an unverified site, and filters by `site`.
  - `events/poll` with `cursor:null` returns `events:[]` and a cursor, and sets `listen_until`.
  - After a logged change, it returns the event with `{eventId,name,timestamp,data,cursor}`, plus `truncated:false`, `hasMore:false` and `nextPollMs:60000`.
  - 60 logged events return 50 with `hasMore:true`.
  - A `condition` filter drops non-matching events.
  - **Review Focus 3:** a cursor for another feed or name, or a `seq` older than the oldest kept row, gives `truncated:true`, no events and a fresh cursor.
  - On `2025-11-25` the method is not found. `events/stream` gets the SEP's not-supported error.
  - `events/subscribe` without a principal gets the SEP's authentication-required error (Task 5 adds the 401 header).
  - With the rate-limit binding stubbed to refuse, `events/poll` gets the SEP's rate-limit error. With no binding, it falls back to `hit()` with `EVENTS_POLL_IP_DAY` (default 2000).
- [ ] **Step 2:** Run `node --test worker/tests/events-mcp.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The rate-limit key is `ctx.ip`, through the binding (`env.EVENTS_POLL_LIMIT.limit({key})`).
  - Take the error codes from the SEP's error table.
  - Event-type descriptions are prefixed with "Site's own words:", as tool descriptions are.
  - `events/list` responses carry the same `CACHE` as `tools/list`.
- [ ] **Step 4:** Run the test, `tests/mcp.test.mjs`, and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): events/list and events/poll`.

### Task 4: API keys and the principal

**Files:**
- Create: `worker/src/events-auth.js`
- Modify:
  - `worker/src/index.js`: add `eventsAuthRoute` to the `workspaceRoute` chain;
  - `worker/src/agent-routes.js`: resolve the principal before `handleMcp`.
- Test: `worker/tests/events-auth.test.mjs`

**Interfaces:**
- Produces:
  - `resolvePrincipal(db, authorizationHeader, now) -> {workspaceId, credentialId, kind} | null`. It accepts `Bearer w3k_…` keys and OAuth access tokens (Task 5 stores those in the same table) and refuses revoked or expired ones. It writes `last_used_day` at most once a day.
  - Workspace routes:
    - `GET /events/credentials`, returning `{keys:[{id,name,created_at,last_used_day,subscriptions}], apps:[…], subscriptions:[{id,name,url_host,expires_at,last_result,last_at,ended_reason}]}`;
    - `POST /events/keys {name}`, returning `{id, key}` (the only time the key is shown);
    - `DELETE /events/credentials/:id`;
    - `DELETE /events/subscriptions/:id`.
  - `revokeCredential(db, workspaceId, id, now)` also deletes that credential's subscriptions and pending deliveries.

- [ ] **Step 1: Write failing tests:**
  - A created key resolves to its workspace. The stored row has no plain key (`token_hash` = SHA-256 hex).
  - A sixth key gives 409 `key_limit`.
  - Another workspace's DELETE gives 404.
  - **Review Focus 5:** after revoke, `resolvePrincipal` gives null, and that key's subscriptions and pending deliveries are gone while another key's stay.
  - `GET /events/credentials` never contains `url_enc`, `secret_enc` or any hash.
  - `/workspace/forget` also deletes the workspace's credentials and subscriptions (add them to the forget batch).
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement. The key is `"w3k_" + base64url(32 random bytes)`.
- [ ] **Step 4:** Run the test and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): API keys and principals`.

### Task 5: OAuth approved by the workspace

**Files:**
- Create: `worker/src/oauth.js`
- Modify:
  - `worker/src/agent-routes.js`: add the public routes under `/public/agent/oauth/*` and `/public/agent/oauth-meta/*`;
  - `worker/src/index.js`: add the workspace route `POST /events/oauth/approve`;
  - `worker/src/mcp.js`: return a 401 with `WWW-Authenticate: Bearer resource_metadata="https://w3gent.vercel.app/.well-known/oauth-protected-resource"` for `events/subscribe` and `events/unsubscribe` without a valid principal.
- Test: `worker/tests/oauth.test.mjs`

**Interfaces:**
- Produces:
  - `protectedResourceMetadata(origin)`, giving `{resource: origin+"/mcp", authorization_servers:[origin], scopes_supported:["events"]}`.
  - `authServerMetadata(origin)`, giving `issuer`, `authorization_endpoint` (`/oauth/authorize`), `token_endpoint` (`/oauth/token`), `registration_endpoint` (`/oauth/register`), `revocation_endpoint` (`/oauth/revoke`), `response_types_supported:["code"]`, `grant_types_supported:["authorization_code","refresh_token"]`, `code_challenge_methods_supported:["S256"]`, `token_endpoint_auth_methods_supported:["none"]` and `scopes_supported:["events"]`.
  - `registerClient(db, body, now)`. It takes `client_name` (≤ 80 characters) and `redirect_uris` (1–5, https or `http://127.0.0.1|localhost`), and is rate-limited per IP with `hit()` (`OAUTH_REGISTER_IP_DAY`, default 20).
  - `describeClient(db, clientId, redirectUri) -> {name, redirectHost} | null`, for the approve page.
  - `approve(db, workspaceId, {client_id, redirect_uri, code_challenge, state, scope}, now) -> {redirect}`. The code lives 10 minutes and is single use.
  - `token(db, form, now)`: authorization code + PKCE, or refresh with rotation.
  - `revoke(db, form, now)`.

- [ ] **Step 1: Write failing tests:**
  - Metadata JSON matches the values above.
  - Register refuses `javascript:` and plain `http://example.com` redirects.
  - The whole flow (register, approve, token with the right `code_verifier`) gives `access_token`, `refresh_token`, `expires_in:3600` and `scope:"events"`. The token resolves through `resolvePrincipal`.
  - A wrong verifier, a reused code, an expired code or a mismatched `redirect_uri` gives `invalid_grant`.
  - A refresh rotates (the old refresh token now fails).
  - **Review Focus 5:** a reused refresh token revokes the connection, and its subscriptions are deleted.
  - `events/subscribe` with no token gives HTTP 401 with the `WWW-Authenticate` value above. `tools/list` with no token is still 200.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Tokens are 32 random bytes base64url, stored as SHA-256 in `event_credentials` (`kind='oauth'`, `client_id`).
  - The connection `name` is the client's own `client_name`.
  - Unknown scopes are refused.
- [ ] **Step 4:** Run the test and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): OAuth approved by the workspace`.

### Task 6: Webhook subscriptions and delivery

**Files:**
- Create: `worker/src/events-webhooks.js`
- Modify:
  - `worker/src/events-mcp.js`: `events/subscribe` and `events/unsubscribe`;
  - `worker/src/index.js`: call `sendWebhooks` in the every-minute branch after `runEventFeeds`.
- Test: `worker/tests/events-webhooks.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–5; `unsafeHost` from `safe-fetch.js`; seal and unseal as in `push.js` (move them to `crypto.js` as `sealText(key, text)` and `unsealText(key, sealed)`, with `push.js` updated to import them); `filterEvents` from Task 3.
- Produces:
  - `subscribe(db, env, principal, {name, params, url, secret}, now) -> {subscriptionId, expiresAt}`. Subscribing again with the same values renews it.
  - `unsubscribe(db, principal, subscriptionId)`.
  - `subscriptionMatches(sub, event) -> boolean`, used by Task 2.
  - `standardSignature(secret, id, timestamp, body) -> "v1,<base64>"`.
  - `sendWebhooks(db, env, now, {fetchImpl}) -> number`.
- Secrets are sealed under `EVENTS_STORE_KEY`. Stored with each subscription: `url_hash = hashId(EVENTS_STORE_KEY, url)`.

- [ ] **Step 1: Write failing tests:**
  - `standardSignature("whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw", "msg_p5jXN8AQM9LWM0D4loKWxJek", 1614265330, '{"test": 2432232314}')` equals `"v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE="`. This is the Standard Webhooks reference vector; check it against the spec repo before relying on it.
  - Subscribe refuses `http://`, `https://127.0.0.1/`, `https://localhost/`, `https://10.0.0.1/` and a bad secret. An 11th subscription gives `subscription_limit`.
  - A logged event that passes the filter is POSTed once, with the four headers and a body of `{eventId,name,timestamp,data}`. The receiver checks the signature with the subscriber's secret.
  - **Review Focus 4:**
    - a 302 counts as a failure and isn't followed;
    - a receiver that hangs past 5 s times out;
    - 500s retry with backoff, and the delivery is dropped 24 hours after the event;
    - 410 deletes the subscription;
    - three 4xx answers give up;
    - one failing subscription doesn't stop another's delivery in the same run.
  - Overlapping `sendWebhooks` runs send each delivery once (claim with `claimed_at`, as in `callbacks.js`).
  - `GET /events/credentials` shows `last_result` and the URL host only.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The timestamp is in seconds.
  - Retries back off `min(60·2^attempts, 1800)` seconds.
  - Each send updates the subscription's `last_result` (the status code or `timeout`).
- [ ] **Step 4:** Run the test and `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): webhook subscriptions and signed delivery`.

### Task 7: Web: proxy, OAuth pages and Settings

**Files:**
- Modify: `web/src/server/agent-proxy.js`. Add `authorization` to `IN` (for `mcp` and `oauth` only) and `www-authenticate` to `OUT`. Accept `application/x-www-form-urlencoded` bodies for `oauth/token` and `oauth/revoke`.
- Create:
  - `web/src/app/.well-known/oauth-protected-resource/route.ts` and `web/src/app/.well-known/oauth-authorization-server/route.ts`;
  - `web/src/app/oauth/register/route.ts`, `web/src/app/oauth/token/route.ts` and `web/src/app/oauth/revoke/route.ts`, all proxied with `proxyAgent`;
  - `web/src/app/oauth/authorize/page.tsx`, the approve page;
  - `web/src/components/app/DeveloperAccess.tsx`.
- Modify: `web/src/app/app/settings/page.tsx`, adding a "Developer access" section.
- Test: `web/tests/agent-proxy.test.mjs` (extend) and `web/e2e/events.spec.ts`.

**Interfaces:**
- Consumes: Task 4's workspace routes through the existing `/api/[...route]` proxy; Task 5's `describeClient` (expose it as `GET /events/oauth/client?client_id&redirect_uri`) and `POST /events/oauth/approve`.
- Approve page copy:
  - "**<client name>** (its own name) wants to receive W3GENT events for this browser's workspace."
  - "It can subscribe webhooks and receive site changes. It can't see your watches, sites or activity."
  - "If you clear this browser, this connection stops working."
  - Buttons: **Allow** and **Deny**. Deny redirects with `error=access_denied` and `state`.
- Settings "Developer access": create a key (shown once, with a Copy button and "You won't see this again"), the list of keys and connected apps (Revoke: "This also ends N webhooks"), and the list of webhooks (host, expiry, last result, Delete).

- [ ] **Step 1: Write failing tests:**
  - The proxy passes `Authorization` for `mcp` and returns `WWW-Authenticate`. It still drops cookies.
  - In e2e, with a fixture OAuth client:
    - open `/oauth/authorize?...`, click Allow, and the browser lands on the redirect with `code` and `state`;
    - Deny gives `error=access_denied`;
    - in Settings, create a key: it's shown once and gone after reload;
    - revoke a connected app: its row disappears.
- [ ] **Step 2:** Run `npm test` in `web/` and `npx playwright test -c e2e/playwright.config.ts events.spec.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement, in the existing Settings style and components. No new dependencies.
- [ ] **Step 4:** Run both again, then the root `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(events): OAuth pages and developer access`.

### Task 8: Docs, manifest, ops counts, evidence

**Files:**
- Modify:
  - `web/src/app/app/docs/page.tsx`: an "Events (experimental)" section covering list, poll, subscribe, the payload, signatures, limits, and "fires when it becomes true, like a watch";
  - `web/agent/agent-manifest.template.json`: the `agent_mcp` note mentions events (check with `build_network.mjs --check`);
  - `worker/src/ops-views.js`: counts of feeds listened to, events today, deliveries sent and failed, keys, OAuth clients and active subscriptions;
  - `worker/src/stats.js` callers: `bump` for `events_poll_first` (a new cursor) and `webhook_delivered_external`.
- Create: `docs/evidence/plan-events/README.md`.
- Modify: `TRACK_H_STATUS.md` and `docs/superpowers/plans/PRIORITIES.md`.
- Test: `worker/tests/ops.test.mjs` (extend): the ops views include the new counts and never a URL, secret or token.

- [ ] **Step 1:** Write the failing ops test. Run it. Expected: FAIL.
- [ ] **Step 2:** Implement the counts and docs. Run `npm test` and the browser suite. Expected: PASS.
- [ ] **Step 3: Evidence (local).** Run an outside client against the local Worker: the official TypeScript SDK client from PR #3209's branch, or fast-agent (poll). Also run a local Standard Webhooks receiver that verifies signatures. Record the commands, outputs and D1 write counts per run in the evidence file.
- [ ] **Step 4:** Fresh whole-branch review, fixes, then commit `docs(events): docs, ops counts, evidence`.
- [ ] **Step 5: Deploy, only with the owner's OK.**
  - Apply migration 0020 remotely.
  - Set `EVENTS_CURSOR_KEY` and `EVENTS_STORE_KEY` as Worker secrets.
  - Deploy the Worker, then the web app.
  - Run the smoke check.
  - Record the live checks: a poll from outside, and a webhook to a public test receiver; plus a name resolving to 127.0.0.1 failing.
  - Record the version and rollback ids.
  - The owner runs one ChatGPT connector test.
