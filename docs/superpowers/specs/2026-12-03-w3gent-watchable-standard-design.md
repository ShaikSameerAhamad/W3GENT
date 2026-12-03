# Differentiator 5: the watchable-feed standard (design, approved by the owner 3 Dec 2026)

**Goal:** a site outside W3GENT can become watchable in a few minutes and see for itself that it works.

## What is built

1. **`/watchable`**, a public page (no account):
   - **Test my feed:** the site's origin in, pass/fail per check out, each failure with how to fix it.
   - **Make:** the site origin, network address, read action name and feed address in; tick the numbers; copy `w3gent.json`. If the site already publishes one, the watch block is added to it, never silently replacing it. A warning says unlisted actions stop being reusable.
2. **`community/watchable.mjs`:** the same check as one dependency-free script. A test keeps it equal to W3GENT's.
3. **JSON Feed** (jsonfeed.org 1.x) as a feed shape: `item_key` is `id`; numbers are in each item's `_w3gent` object; `date_modified` is the source time; `_w3gent.revision` the revision. Only `id` and `_w3gent` are read.
4. **`<w3gent-watch>`** button (`community/button/w3gent-watch.js`, self-hostable): a plain link to `https://w3gent.vercel.app/watch?provider&item&field&op&value[&action]`. W3GENT shows the draft read fresh from the provider and the visitor confirms there. No caller is claimed and nothing is sent back. VoltParts carries one as the live proof.
5. **Docs**, and a short outreach message the owner sends (Claude sends nothing).

## Limits

- Watches stay "one number on an existing item". "A new item appeared" is out of scope.
- The public check and field lookup are SSRF-safe (existing safe fetch), limited per IP, and return field names and pass/fail, never feed values.
- Feed limits unchanged: own origin, CORS `*`, JSON, 256 KB.

## Approaches considered

Public page (chosen: entrants and judges can use it with no setup); inside the app only (needs the site added first); script only (judges would not see it).
