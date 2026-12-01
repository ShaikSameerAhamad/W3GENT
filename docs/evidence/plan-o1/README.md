# O1 evidence: the owner workspace structure

**Plan:** `docs/superpowers/plans/2026-12-01-w3gent-o1-owner-workspace-structure.md`
**Design:** `docs/superpowers/specs/2026-12-01-w3gent-owner-workspace-design.md`, with the mockups the owner approved in `docs/mockups/o1/`
**Branch:** `feat/w3gent-owner-workspace`
**Deployed:** 2 Dec 2026:
- migration `0012_owner_workspace.sql` applied to D1 `w3gent`;
- the Worker at https://w3gent-api.shaiksameer5861.workers.dev (version `8d38fd42`);
- https://w3gent.vercel.app, with `NEXT_PUBLIC_DEMO_DASHBOARD` set to VoltParts' public dashboard;
- VoltParts' site only: it now publishes W3GENT's verification line at `/.well-known/w3gent-verify.txt`, an additive change. No VoltParts Worker, D1 or record changes.

## What shipped

W3GENT's app is rebuilt around the site, for owners of agentic sites first.
- **One frame for every page.**
  - A sidebar on desktop, an icon rail on tablets, and a top bar with a floating tab bar and a More sheet on phones.
  - The site switcher has "Your sites" (verified) and "Following".
  - "Search or ask" opens the command palette (`Ctrl K`, `⌘K` or `/`).
  - An Ask W3GENT panel holds W3GENT's own agent. Its runtime is mounted once, so the chat survives page changes.
- **The front door** (`/app`) opens your verified site, then Watches, then a site you follow, then onboarding.
- **Onboarding:** "Add your site. See who uses it." It has one field, "Try one: VoltParts / Mendwell", and a preview of what you'll see (shapes only, no invented numbers).
- **Each site** has three pages:
  - **Overview:** one suggested next move, what other sites can call, and a health summary. A followed site gets an inline verify card instead of the next move.
  - **Actions & kit:** capabilities and the site's shares.
  - **Health:** collapsible sections with status dots and the exact fix for any failing check.
- **Server file checks per site:** W3GENT's server checks HTTPS, the manifest, the network file, CORS and the agents, and the header shows the result as a status pill ("Healthy · 9/9 checks").
- **Public dashboard:** a verified owner can turn on a read-only link at `/d/<token>` showing the site's health only. It is `noindex`, pauses when the ownership proof no longer holds, and a new link replaces the old one.
- **Sites are named by their brand** (VoltParts), not their network name (parts_supply).
- **Old links still work:** `/app/sites`, `/app/sites/<id>`, `/app/capabilities`, `/app/list` and `/app/activity` lead to their new places. Push alert URLs are unchanged.
- **Settings** now holds the workspace details, the activity log, the AI model setting and W3GENT's public files.

## Checks

| Check | Result |
|---|---|
| Worker unit tests | 276/276 |
| Web unit tests | 262/262 |
| Browser tests (Playwright) | 84/84 in the final full run. Earlier runs: 79/82, then 83/84 with a once-only timing flake in `watches.spec:103`, which passed alone and in the final run |
| Type check, lint | clean (0 errors; one older warning in `inspect.js`) |
| Live smoke | all checks pass, including the new O1 checks ([smoke-live.txt](smoke-live.txt)) |
| Fresh whole-branch review | "With fixes": no critical findings and 4 important ones, all fixed with tests that failed first; minor findings deferred to PRIORITIES ([ledger.md](ledger.md)) |

## Production, checked in the browser (2 Dec)

1. **Onboarding:** in a fresh workspace, "Try one: VoltParts", then the consent card, led to VoltParts' Overview with "Healthy · 9/9 checks".
2. **Verification:** the code was published on VoltParts and checked, and VoltParts became "Verified owner", with the next move "Run the full test" ([01-verified-overview.jpg](01-verified-overview.jpg)).
3. **Public dashboard:** turned on for VoltParts. A request with no workspace got 200, `X-Robots-Tag: noindex`, "VoltParts on W3GENT · Healthy · 9/9 checks", and no workspace or site ids in the HTML ([03-public-dashboard-voltparts.jpg](03-public-dashboard-voltparts.jpg)).
4. **The judge's path:** the landing page's "See a live dashboard" opens the VoltParts dashboard ([02-landing-live-dashboard-link.jpg](02-landing-live-dashboard-link.jpg)). The landing page's 3D loader takes about 10 seconds; the dashboard then opens in about a second.
5. **Phone width (375 px):** switcher, tab row, next move and bottom bar ([04-phone-overview.jpg](04-phone-overview.jpg)).
6. **Old routes:** checked by the smoke script (308 to the new paths) and the browser tests.

## Notes for the owner

- **The landing button stays "Launch Studio"**, because your design handoff fixes that wording everywhere. A quiet "See a live dashboard" link is added next to it. Say if you'd rather use the plan's "Add your site".
- **VoltParts' verification belongs to the built-in browser's workspace.** To manage VoltParts from your own Chrome, verify it there too. The file can hold several codes, one per line.
- **Analytics** (Who's waiting, Callers, the analytics tiles) arrive with O2's data. O1 shows real data only.
