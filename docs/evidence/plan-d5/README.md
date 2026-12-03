# Differentiator 5 evidence: the watchable-feed standard

**Design:** `docs/superpowers/specs/2026-12-03-w3gent-watchable-standard-design.md` · **Plan:** `docs/superpowers/plans/2026-12-03-w3gent-d5-watchable-standard.md`
**Deployed 3 Dec 2026:** W3GENT Worker `4e44f79a` (rollback: `03cf9d2d`; no migration), https://w3gent.vercel.app, and the VoltParts site.

## What shipped
- `/watchable`, no account: "Test my feed" and a `w3gent.json` generator that adds to an existing file.
- `community/watchable/cli.mjs`: the same checker, byte-identical files.
- JSON Feed as a feed shape.
- `<w3gent-watch>` button and `/watch`; VoltParts carries one for the sold-out Pixel 7a screen.
- Docs.

## Checks
- `npm test`: root 8, Worker 419, web 332. Provider tests 159. Browser tests 113/113.
- Fresh review: no critical or high findings; 2 medium and 6 low, fixed (tests for the generator, check and button ones failed first).
- Live smoke passes for W3GENT ([smoke-live.txt](smoke-live.txt); the first run dropped on a network reset) and both providers ([smoke-providers.txt](smoke-providers.txt)).
- Production: the check passes VoltParts and Mendwell ([02](02-test-my-feed.jpg), [cli](cli-voltparts.txt)); the VoltParts button's link opens the draft with the live value ([01](01-watch-link-on-production.jpg)).

## Needs the owner
- Press the VoltParts button in your own browser and Start the watch (not pressed on production by Claude).
- Send the outreach message (`docs/outreach/watchable-message.md`) to entrants.
- No outside site has adopted the standard yet.

## Rulings
- The community checker is a copy of the Worker's files, not a second implementation.
- A button link claims no caller (`requestedBy` is optional on the external watch routes), so nothing is sent back.
- Only "one number on an existing item"; "a new item appeared" is not a condition.

## Deferred minors
- Opening `/watch` creates a workspace (no watch) before Start.
- Link-started watches count in a provider's demand totals as from w3gent.vercel.app.
- The public field lookup tells whether a public https address serves a list of items.
