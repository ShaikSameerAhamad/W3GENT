# Differentiator 4 evidence: watches across two sites

**Design and plan:** `docs/superpowers/plans/2026-12-03-w3gent-d4-two-site-watches.md`
**Deployed 3 Dec 2026:** W3GENT migration `0017` (restore bookmark before it: `00000056-00000081-00005136-a2d51d2bebd9c9ed12840449f42ef34e`) and Worker `03cf9d2d`, https://w3gent.vercel.app; Mendwell Worker `1e79f9e0` and site.

## What shipped
One alert only when conditions on two sites are both true, then a two-step plan with each step confirmed in that site's own window. Mendwell publishes days to its next free repair slot.

## Checks
- Worker 408, web 321, provider 159 unit tests pass; browser tests 109/109.
- Fresh review: "With fixes", 0 critical, 4 important, all fixed with tests that failed first.
- Live smoke passes for W3GENT and both providers.
- Production: a pair was created from the form ([02](02-pair-form.jpg)), shows on both watch cards ([01](01-pair-on-production.jpg)), and deleting one removed both.

## Needs the owner
A real alert (testing guide, section 18): it needs the stock or the slots to change, and a notification and two confirmations in your own browser.

## Rulings
- A pair is two ordinary watches; the second alert is linked and silent, so each step keeps its own receipt.
- A failed read or a pause never re-sends an alert; only a good read that is false arms it again.
- Pairs are made only inside W3GENT, between two different sites.
- Removing either site removes the pair.

## Deferred minors
- A half-finished pair creation leaves an activity entry and uses the daily allowance.
- Step 2 is rechecked when the page opens, not again after step 1.
- Skipping step 2 keeps the alert under "waiting" until dismissed.
- A pair's feeds that offer only boolean or no allowed cadences aren't handled in the form.
- Every Mendwell service shows the same next-slot number, because its slots aren't per service.
