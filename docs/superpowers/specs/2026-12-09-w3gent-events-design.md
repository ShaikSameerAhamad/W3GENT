# W3GENT Events: design (9 Dec 2026)

## Intent

Let real agent builders, not only judges, get told when something changes on an agentic site. The agent can be a script, an MCP client such as fast-agent, an agent framework (Hermes, OpenClaw, Eve), or ChatGPT. W3GENT serves the MCP Events extension (`io.modelcontextprotocol/events`, SEP-3415: Final 11 Nov 2026, extension Beta) from feeds that sites declared in `w3gent.json`. Spec §1.1 says event-driven work "requires a hosted runtime or another service", and §7 lists event-based agents; W3GENT becomes that service.

The owner chose (9 Dec): real builders as the audience; poll **and** webhooks; sign-in by API keys plus OAuth that the browser workspace approves, with no accounts; events only for feeds someone has subscribed to.

Research: `reports/MCP Events research.md` (local, not committed).

## Goals

- `events/list` and `events/poll` on `/mcp`, with no sign-in.
- `events/subscribe` and `events/unsubscribe` (webhook delivery), for callers signed in with an API key or OAuth.
- Event kinds: an item appears (`item.added`), an item's declared fields change (`item.changed`), an item disappears (`item.removed`). A number condition (field, op, value, the same five ops as watches) can filter any of them.
- OAuth 2.1 good enough for ChatGPT's custom connector: protected resource metadata, authorization server metadata, dynamic client registration, PKCE (S256), and an approve page where the browser's workspace consents.
- API keys created on Settings: shown once, revocable, tied to the workspace.
- Docs page, plus a worked example with the official reference client or fast-agent.
- Measures by 11 Jan, all exact counts:
  - API keys and OAuth clients that made at least one events call;
  - active webhook subscriptions, and webhooks delivered to receivers other than W3GENT's own test receiver (at least one);
  - feeds listened to and minutes listened per day, from the `listen_until` writes that already happen.
  - *(My call.)* Distinct poll IPs aren't counted: that would need a write per caller, and no IP or IP hash is stored.

## Non-goals

- Push delivery (`events/stream`). It needs long-lived Worker connections. Refuse it with the spec's standard "not supported" answer.
- Real accounts or passwords (owner rule: no logins until after the hackathon).
- Events from shop products watched without a file (Open 3). Those shops never opted in.
- Any action on the caller's behalf. Events state facts; the agent decides what to do.
- Replacing watches, pushes or the callbacks from differentiator 3. They stay as they are.

## Anti-goals (failures even if it works)

- W3GENT reads a site more often than its `min_poll_interval_seconds`, or reads feeds nobody listens to.
- An event carries a field the site didn't mark as safe, or anything about a W3GENT person or workspace.
- A webhook can be pointed at a private address or redirected, or reaches anyone the subscriber doesn't control.
- A missed event is silent. `truncated: true` must say so.
- D1 writes grow with the number of callers rather than with the number of changes.

## Constraints

- Cloudflare Workers free plan and D1 (about 100k writes a day, already spent in part by the every-minute `ops_state` write and watches). Vercel web on `w3gent.vercel.app` proxies `/mcp` to the Worker (`web/src/app/mcp/route.ts`).
- `/mcp` is hand-written (`worker/src/mcp.js`), stateless, and speaks 2026-07-28 plus two 2025 revisions. Events requires 2026-07-28: on the legacy revisions, events methods answer "Method not found".
- Workspaces are anonymous: an httpOnly cookie secret whose SHA-256 is stored (`worker/src/workspace.js`).
- The spec allows poll for callers who aren't signed in, and refuses subscribe/unsubscribe without an authenticated principal. Webhooks use the Standard Webhooks profile: HMAC-SHA256 with a secret the client supplies (`whsec_` plus 24–64 bytes base64), headers `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,`) and `X-MCP-Subscription-Id`.
- ChatGPT's connector accepts only OAuth or no authentication. It sends no API keys and supports no client-credentials grant.
- Copied runtime files are changed only through `web/agent/patches/`. Events doesn't need runtime changes.

## Approaches

**Sign-in** (owner picked B):
- A. API keys only. Smallest, but doesn't reach ChatGPT.
- **B. API keys plus OAuth approved by the browser workspace.** Reaches scripts and ChatGPT, with no accounts. If the browser is cleared, the workspace and its connections are lost.
- C. Real accounts plus OAuth. Breaks the no-login rule.

**How events are produced** (owner picked 1):
- **1. Only subscribed feeds, one shared log per feed.** The every-minute run fetches a feed only while someone is listening, compares it with the previous copy, and writes changes once. Each caller's condition is applied on delivery.
- 2. Every verified feed, always. History from first sight, but writes grow with the number of sites, and it reads sites nobody listens to.
- 3. Compare on each poll, with no background run. Dropped: callers would see different events, cursors break, and webhooks still need the run.

## Design

### Event types: what `events/list` returns

One event type per declared watchable capability: name `w3gent.<site-host>.<action_name>`, with a `title` and a description taken from the declaration. The site's own words are marked as data, as `/mcp`'s other descriptions are. Its params schema:
- `kinds`: an array of `item.added`, `item.changed` and `item.removed`. The default is all three.
- `item`: optional, one item key value.
- `condition`: optional, `{ field, op, value }`, checked with `parseCondition` against `safe_fields`. *(My call.)* A condition matches only when it **becomes** true, the same as watches:
  - `item.changed` matches when the condition was false on the old values and is true on the new ones. `event_items` keeps every safe field's last value, so the old value is always known.
  - `item.added` matches if the condition holds for the new item.
  - `item.removed` never matches a condition.
  - Docs say "fires when it becomes true, like a watch".

`events/list` takes an optional `site` (an origin) to filter the list. It is cacheable, like `tools/list`. It lists only verified sites whose current declaration passes W3GENT's checks, and never shop sources.

Event `data`:

```json
{ "kind": "item.changed", "site": "https://voltparts…", "action": "get_part_availability",
  "item": "SCR-PXL7A-01", "fields": { "stock": 3, "price": 2490 }, "previous": { "stock": 0 },
  "revision": "…", "source_time": "…", "declaration_sha256": "…", "verify": "https://w3gent.vercel.app/…" }
```

`fields` holds only `safe_fields`. `previous` holds only the fields that changed. There is no workspace or person data.

### Shared feed log

New tables (migration 0020):
- `event_feeds`: `site_id`, `capability_id`, feed URL, item key, safe fields, `min_poll`, `listen_until`, `due_at`, failure and backoff columns, `last_ok_at`, and the declaration hash.
- `event_items`: per feed and item key, a SHA-256 of the item's safe fields plus their last values (for `previous`).
- `feed_events`: `seq` (integer, ascending per feed), `feed_id`, `event_id`, `kind`, `item_key`, `data` JSON, `created_at`. Kept for 7 days.

A feed is **listened to** while either is true:
- a poll in the last 15 minutes (polling sets `listen_until = now + 15 min`, written at most once a minute per feed);
- an active webhook subscription.

The every-minute run picks feeds that are listened to and due, no more often than their `min_poll`. It reuses the watch engine's fetch (`fetchFeed`, same safe fetch and size caps), parse (`indexFeed`, both feed shapes) and backoff. It then compares item hashes with `event_items` and writes `feed_events` rows and changed `event_items` rows in one batch. When nothing changes, it writes only the feed's `due_at` and `last_ok_at`.

The first fetch for a feed records the baseline and emits no events. A failed fetch emits no events, and after 3 missed cadences the feed is stale (the same rule as `isStale`). A feed whose declaration later fails the daily recheck stops being fetched: its subscriptions are ended. *(My call, at plan time.)* Settings shows "Ended" and the reason; no extra webhook is sent.

Per-run caps are set through environment variables, like `EVENTS_PER_RUN`. Proposed: 10 feed fetches and 20 webhook sends per run.

### Poll

`events/poll` takes `{ name, params, cursor }`. It needs no sign-in and reads only D1. *(My call.)* It is rate-limited per IP with the Workers Rate Limiting binding, not D1's `hit()`, which writes on every request and would make writes grow with callers. If the binding isn't available on the free plan, use `hit()` with a low per-IP daily cap and record the write cost in the evidence.
- The cursor is opaque: `base64url(feed_id:seq)`, signed with HMAC by a Worker secret so it can't be forged.
- `cursor: null` means "from now". It returns no events plus the current cursor, and starts listening.
- `truncated: true` when the cursor's `seq` is older than the 7-day window or the feed was rebuilt. A fresh cursor comes with it.
- It returns up to 50 events after applying `kinds`, `item` and `condition`. `hasMore` reflects that limit. `nextPollMs` is `max(60 s, min_poll)`.
- If the feed was not being listened to, the first poll starts listening and returns no events. Events begin after the next fetch.

### Webhooks

`events/subscribe` takes `{ name, params, url, secret }` and needs an authenticated principal (API key or OAuth token). It returns a subscription id.
- `url` must be `https://` and is never followed through a redirect.
- *(My call.)* Private addresses are kept out in two layers:
  - `safe-fetch.js`'s literal check refuses IP literals, `localhost` and private names;
  - a Worker's outbound `fetch` can't reach private networks (Cloudflare doesn't route RFC 1918 or loopback without a Tunnel or VPC binding), so a public name that resolves to a private IP still reaches nothing.
  - Nothing is resolved by DNS-over-HTTPS: the answer could change before the send anyway.
  - Tests cover the literal cases. The evidence records a live attempt at a name that resolves to 127.0.0.1 failing.
- `secret` must match the spec's `whsec_` format. It is stored encrypted with the existing push-key encryption, never in plain text.
- At most 10 subscriptions per workspace and 1 per (workspace, URL, name, params).
- Subscriptions expire after 30 days unless renewed by subscribing again with the same values.

Delivery reuses the callback sender's pattern (`worker/src/callbacks.js`): claim, a 5-second timeout, no redirects, and retries with backoff for up to 24 hours. Then:
- A 410 ends the subscription.
- Other 4xx answers give up after 3 tries. This fixes the deferred callback finding where every 4xx except 410 was retried.
- Signing follows Standard Webhooks exactly, with `webhook-id` = `event_id` so receivers can dedupe.
- Delivery has its own row (`webhook_deliveries`: subscription, `feed_events.seq`, attempts, next try, done). Rows are written only for events that pass the subscription's filter.

*(My call.)* Each subscription records the API key or OAuth connection that made it. Revoking that key or connection ends its subscriptions, and Settings says how many before Revoke.

`events/unsubscribe` deletes a subscription. Only the workspace that made it can do so. Settings also lists a workspace's subscriptions, with delete and the last delivery result.

### Sign-in: API keys

- Settings has a "Developer access" section: create a key (shown once, `w3k_` plus 32 random bytes base64url), name it, list keys, revoke.
- Only a SHA-256 of the key is stored. At most 5 keys per workspace.
- Sent as `Authorization: Bearer w3k_…` to `/mcp`.
- A key acts as its workspace for events methods only. Tools stay public, unchanged.

### Sign-in: OAuth, approved by the workspace

Served on `w3gent.vercel.app`, where the workspace cookie lives:
- `/.well-known/oauth-protected-resource` for `/mcp`.
- `/.well-known/oauth-authorization-server`.
- `POST /oauth/register` for dynamic client registration: public clients only, HTTPS redirect URIs or loopback, rate-limited per IP, and unused clients pruned after 7 days.
- `/oauth/authorize`: an approve page. It shows the client's name as that client's own claim, its redirect host, and the only scope offered, `events` ("subscribe to and receive W3GENT events for this workspace"). The visitor clicks Allow or Deny. With no workspace yet, it creates one, the same as a first visit.
- `POST /oauth/token`: authorization code with PKCE S256 only. Access tokens last 1 hour and refresh tokens 30 days, rotated on each use. Only hashes are stored.

`/mcp` answers 401 with `WWW-Authenticate` pointing to the resource metadata when an events method that needs sign-in arrives without a valid token. Other methods never ask for a token. Settings lists connected apps with Revoke.

The OAuth endpoints live in the Worker and are reached through the web proxy, like `/mcp`. The proxy (`web/src/server/agent-proxy.js`) must start forwarding `Authorization` in, and `WWW-Authenticate` back, for `/mcp`. The approve page is a web page that posts to the Worker with the cookie.

### Fit with what exists

- `server/discover` and `initialize` add the events capability only for 2026-07-28.
- `agent_mcp` in W3GENT's manifest notes that events are available.
- The Docs page gets an "Events" section.
- The ops console gets counts: feeds listened to, events written today, deliveries sent and failed, poll calls, OAuth clients and keys. It never shows URLs, secrets or tokens.
- `product_stats` gets the adoption counts above.
- `site_events`-style pruning: `feed_events` after 7 days, finished deliveries after 7 days, expired subscriptions and unused OAuth clients deleted. Pruning was a deferred finding for other tables; it is done here for the new ones.

### Safety and limits

- A site's text in event names and descriptions is data, never instructions, labelled the same as in tools.
- A workspace can only see and end its own subscriptions, keys and connections.
- Every outbound fetch uses the existing safe fetch. Feeds stay on the provider's own origin (`feedOnOrigin`).
- A blocked or ops-hidden site stops producing events. Its subscriptions end the same way, shown in Settings.

### Tests (builder fills in detail)

- Worker unit tests for: comparison and baseline, cursor forgery and truncation, filters, rate limits, SSRF and redirect refusal, Standard Webhooks signatures against the spec's test vector, retries and 410, OAuth PKCE, token rotation and revoke, and key hashing.
- An end-to-end run against a loopback provider feed: poll sees `item.changed`, and a webhook receiver verifies the signature.
- One run with an outside client (the official reference client or fast-agent) recorded in `docs/evidence/plan-events/`.
- One ChatGPT connector test on production, run by the owner.

## Left to the builder

- Table and column names, and migration details.
- Exact cap numbers, set through environment variables, with D1 write estimates in the evidence.
- How the approve page looks, within the existing Settings and app style.
- Whether OAuth code lives in one module or several.
- The exact refusal codes, from the SEP's error table.

## Open risks

- The extension is Beta: method or field names may change before clients settle. Label the feature experimental in Docs.
- ChatGPT's support was written against the draft. If its webhook flow differs from the Final SEP, follow the SEP and note the difference.
- A workspace lost to a cleared browser loses its keys and connections. Say so on the approve page and in Settings.
