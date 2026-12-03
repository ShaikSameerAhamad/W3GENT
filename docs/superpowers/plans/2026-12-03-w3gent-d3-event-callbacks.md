# Event Callbacks to the Calling Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fired watch that another site started sends that site a signed, personal-data-free event, and Mendwell turns it into a booking offer.

**Architecture:** The caller declares an endpoint in its `w3gent.json`. The Worker stores endpoint and random reference on the watch, and the every-minute run delivers signed events. Mendwell's Worker verifies and stores them; its page asks for its own references.

**Tech Stack:** Cloudflare Workers + D1, Next.js 15, Ed25519 (WebCrypto), `node --test`, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-03-w3gent-event-callbacks-design.md`

## Global Constraints

- The box is unticked by default; copy: "Also tell <host> when it happens". Watch page: "<host> is told when this fires" and "Stop telling <host>".
- The endpoint is https (loopback only in tests) and on exactly the caller's origin. Redirects are not followed.
- Reference: `cbr_` + 32 random bytes base64url. Made by W3GENT, never taken from a request.
- Event body, exactly: `{type:"w3gent.watch.matched", id, ref, sentAt, provider, actionName, item, field, op, value, observed, followupAction}`.
- Headers: `w3gent-signature` (base64 Ed25519 over the RFC 8785 canonical body), `w3gent-key` (`sha256:` fingerprint).
- At most `EVENTS_PER_RUN = 3` sends a minute, 5 s timeout, 5 attempts with backoff; 2xx done; 410 removes the callback.
- Free plan: about 50 subrequests and 50 D1 queries per invocation. Events never delay watch checks or push.
- Provider changes are additive. Booking still happens only in Mendwell's own confirmation.

## Review Focus

- An endpoint that is slow, errors, redirects or is down: watches and push carry on; retries stop after 5.
- The caller removes its declaration after the watch starts: stored callbacks still go to the stored same-origin endpoint until the visitor stops them or it answers 410.
- A replayed, forged, altered or day-old event at Mendwell: refused or ignored, never a duplicate offer.
- A visitor who unticks, stops, deletes the watch or forgets the workspace: nothing more is sent.
- A second `start_watch` for a watch that already exists, with or without the tick, or from another caller.

---

### Task 1: Declaration, storage and the key
**Files:** Create `worker/migrations/0015_callbacks.sql`, `worker/tests/callbacks.test.mjs`. Modify `worker/src/declaration.js`, `community/schemas/capabilities.v1.schema.json`, `worker/tests/helpers.mjs`.
**Produces:** `parseDeclaration` accepts `events: {endpoint}` and returns `declaration.events = {endpoint}|null`; an off-origin or non-https endpoint is reason `events`. Columns `watches.callback_url`, `callback_ref`; `watch_events.callback_done_at`, `callback_attempts`, `callback_next_at`.
- [ ] Failing tests: valid endpoint parses; off-origin, http, credentials and extra keys give `events`; declarations without `events` are unchanged. Implement, pass, commit.

### Task 2: Opting in and out
**Files:** Modify `worker/src/watches.js`, `index.js`; test `callbacks.test.mjs`.
**Produces:** external draft returns `draft.tell: {host}|null` (the caller's declaration read once, fail closed); external create accepts `tell: boolean` and returns `callbackRef` only when stored; `toWatch(...).tells: host|null`; `DELETE /watches/:id/callback`.
- [ ] Failing tests: no declaration → `tell: null` and `tell:true` ignored; ticked → ref matches `/^cbr_[A-Za-z0-9_-]{43}$/`; unticked → none; existing watch + tick adds it for the same caller; another caller replaces both url and ref; existing + no tick leaves it; a body with `callbackRef` or `endpoint` is 400; DELETE clears; another workspace 404. Implement, pass, commit.

### Task 3: Signed delivery
**Files:** Create `worker/src/callbacks.js`. Modify `watch-run.js`, `signed-index.js` (export the PEM helpers it needs), `index.js` (`GET /events/key`), `wrangler.toml`.
**Produces:** `sendCallbacks(db, env, now, {fetchImpl}) -> number`, run after push; signs with secret `CALLBACK_SIGNING_JWK`; sends nothing without it.
- [ ] Failing tests: one POST per event with the exact body keys and a signature that verifies against `/events/key`; none for watches without a callback or after DELETE; 500 retries with growing `callback_next_at` and stops after 5; 410 clears the watch's callback; a redirect counts as failure; 4 due events send 3; a throwing fetch leaves watch results intact. Implement, pass, commit.

### Task 4: W3GENT's window, watch page and key file
**Files:** Modify `web/public/bridge/start-watch-window.js`, `bridge-actions.js` (description), `web/src/lib/agentic/start-watch.js`, `web/src/server/backend.js`, the watch detail page, Docs, `docs/TESTING_GUIDE.md`; create `web/src/app/events.pub.pem/route.ts` (re-include it in `.gitignore`, which ignores `*.pem`).
- [ ] Failing unit tests: spec carries the checkbox only with `draft.tell`; `onConfirm({tell:true})` posts `tell` and the result carries `callbackRef`; unticked omits both; proxy allows `DELETE watches/:id/callback`; the key route serves the PEM. e2e: the fixture caller declares an endpoint, tick, see "is told", stop. Implement, pass, commit.

### Task 5: Mendwell receives
**Files:** `provider-sites/backend-worker/{migrations/0003_w3gent_events.sql,src/events.js,src/index.js,wrangler.toml}`, `mendwell/api/index.js`, `mendwell/public/.well-known/w3gent.json`; tests in both folders.
**Produces:** `POST /api/w3gent/events` (no origin check; signature verified with the pinned `W3GENT_EVENTS_KEY`; `mode b` only) → 204, 401 bad signature, 410 never; `GET /api/w3gent/events?ref=` → `{ok, events:[{id,provider,item,field,observed,followupAction,sentAt}]}`.
- [ ] Failing tests: a signed event is stored once; replay is a no-op; altered, unsigned, other-key and older-than-24h are refused; VoltParts answers 404; an unknown ref is an empty list; rows older than 7 days are dropped. Implement, pass, commit.

### Task 6: Mendwell offers the booking
**Files:** Create `mendwell/public/w3gent-followup.js` and its styles; modify `mendwell/patch-runtime.mjs` (dispatch `w3-partner-result` after a partner action returns), `index.html`; test.
**Produces:** the page stores `callbackRef` from a `start_watch` result from W3GENT's origin (at most 5, in localStorage), asks on load and on becoming visible, and shows "Your part is in, book the repair?" with the item and provider, "Book a repair" (fills the chat) and "Dismiss".
- [ ] Failing tests: the patched runtime dispatches the event and returns the same result; only W3GENT results are kept; text is escaped; dismissed events stay dismissed; no ref means no request. Implement, pass, commit.

### Task 7: Review, deploy, evidence
- [ ] All suites, `tsc`, eslint; fresh opus review; fix with failing tests first.
- [ ] Make the signing key (`wrangler secret put CALLBACK_SIGNING_JWK`), apply migrations (record bookmarks), deploy Worker, web, Mendwell Worker and site; run both smokes.
- [ ] Production: a signed test event reaches Mendwell and a forged one is refused. The tick-to-offer flow in a real browser is the owner's check (the built-in browser blocks pop-ups).
- [ ] `docs/evidence/plan-d3/`, PRIORITIES, memory, PR for approval.
