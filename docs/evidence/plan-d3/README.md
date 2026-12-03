# Differentiator 3 evidence: callbacks to the calling site

**Plan:** `docs/superpowers/plans/2026-12-03-w3gent-d3-event-callbacks.md` · **Design:** `docs/superpowers/specs/2026-12-03-w3gent-event-callbacks-design.md`
**Deployed 3 Dec 2026:** W3GENT migration `0015` and Worker `7beb7a0a`, https://w3gent.vercel.app; Mendwell migration `0003`, Worker `ec85e103` and site. Restore bookmarks are in [ledger.md](ledger.md).

## What shipped

A site that declares an events endpoint can be told when a watch it started fires, only if the visitor ticks it in W3GENT's window. Events are signed (key at `/events.pub.pem`), carry no personal data, and the visitor can stop them on the watch page. Mendwell receives them and offers the booking.

## Checks

| Check | Result |
|---|---|
| Worker, web, provider unit tests | 396, 319, 158 pass |
| Browser tests | 106/106 before the review fixes; watch and caller specs 17/17 after |
| Live smoke | W3GENT ([smoke-live.txt](smoke-live.txt)) and provider sites ([smoke-providers.txt](smoke-providers.txt)) pass |
| Fresh whole-branch review | "With fixes": 0 critical, 3 important, fixed ([ledger.md](ledger.md)) |

## Production

- A signed test event was accepted (204), a replay stored nothing new, an altered one was refused (401).
- Mendwell showed the offer ([01](01-mendwell-offer.jpg)); "Book a repair" wrote the request into its assistant. The reference was set by hand for this check.

## Needs the owner

The whole path in a real browser (testing guide, section 17): tick in W3GENT's window from Mendwell, restock in VoltParts' admin, reopen Mendwell. The built-in browser blocks the pop-up window.
