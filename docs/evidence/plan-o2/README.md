# O2 evidence: owner analytics and the watcher area

**Plan:** `docs/superpowers/plans/2026-12-01-w3gent-o2-owner-analytics-watcher.md`
**Design:** owner workspace design, and §7.15 of `docs/superpowers/specs/2026-11-23-w3gent-design.md`
**Branch:** `feat/w3gent-owner-analytics`
**Deployed:** 2–3 Dec 2026:
- migration `0013_owner_analytics.sql` on D1 `w3gent` (restore bookmark `00000049-000001a2-00005135-87290fef71766115a421b6f9d37aa6fb`);
- `w3gent-api` (version `33fb6344`) and the new `w3gent-ops` (`d0d9dc0f`);
- provider Workers VoltParts (`cfca3c6e`) and Mendwell (`b452c426`), and both provider sites;
- https://w3gent.vercel.app.

## What shipped

- **Owner:** Overview tiles (Waiting, Calls, Alert → receipt), calls chart, "Since your last visit", Who's waiting, Callers, owner push alerts, and the same numbers on the public dashboard. Counts under 3 are never shown for people or items.
- **Watcher:** installable Inbox with an offline page, receipts wallet with the provider's check link and export, Drift Guard, and the evidence seen at confirm.
- **Background:** an hourly owner pass (daily file recheck per verified site, ownership proof re-read, alerts), `product_stats`, and the ops console Worker.
- **Providers:** a receipt check route and a demand panel in each admin page.

## Checks

| Check | Result |
|---|---|
| Worker unit tests | 358/358 |
| Web unit tests | 291/291 |
| Provider tests | 142/142 |
| Browser tests (Playwright) | 100/100 |
| Type check, lint (`src`, `tests`, `e2e`) | 0 errors, 4 warnings |
| Live smoke | all checks pass ([smoke-live.txt](smoke-live.txt)) |
| Fresh whole-branch review | "With fixes": 0 critical, 5 important, all fixed with tests that failed first; minors deferred to PRIORITIES ([ledger.md](ledger.md)) |

## Production

1. VoltParts verified; one share's embed opened 3 times gave Calls 3 on the Overview ([01](01-overview-real-calls.jpg)) and "W3GENT · share link 3" in Callers ([02](02-callers.jpg)).
2. The public dashboard shows the same numbers ([03](03-public-dashboard.jpg), phone: [05](05-phone-public-dashboard.jpg)).
3. VoltParts' demand key answers with `items: []` and 2 hidden items; the same key on Mendwell is refused (401).
4. The empty Inbox at phone width ([04](04-phone-inbox.jpg)).
5. The owner pass runs hourly; all four verified sites were re-checked on 3 Dec at 03:47 UTC.

## Not yet checked: needs the owner

- **Ops console:** turn on Cloudflare Access for `w3gent-ops`, then set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` and redeploy. Until then it refuses every request (`ops_not_configured`).
- `CF_ANALYTICS_TOKEN` (optional).
- ~~The demand counts in VoltParts' admin page~~: checked 14 Dec, see [live-checks-2026-12-14.md](live-checks-2026-12-14.md).
- Install on Android and receive a real push. (Installability and the offline page were checked 14 Dec in Chromium as Android; the real phone and push are still the owner's.)
- ~~Reserve from an alert, then check the receipt and its evidence~~: checked 14 Dec, receipt VP-FAB3CBCB confirmed by VoltParts.

## Note

The built-in browser lost its W3GENT cookie between 2 and 3 Dec, so the workspace that verified VoltParts there is no longer reachable from it. To manage VoltParts from your own browser, verify it there; the verification file holds one code per line.
