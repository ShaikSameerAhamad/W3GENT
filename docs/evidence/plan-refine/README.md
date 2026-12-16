# SaaS refine: evidence (16 Dec 2026)

Branch `feat/saas-refine`, local stack (Next build on :4100, the Worker with local D1 on :7788, fixture sites on 77xx). Not deployed.

## Tests

- `npm test` (root, Worker, web): 25 / 582 / 415 pass, 0 fail.
- Full browser suite `npm --prefix web run e2e`: 184/184 pass (6.8 min), before Task 16's additions.
- `web/e2e/refine-a11y.spec.ts`: 4/4 pass. On every app page (Dashboard, Waits, New wait, a wait, Inbox, Receipts, Discover, Compare, Tour, Settings, Docs, the example, and a site's Overview, Health and Actions & kit), at 1440 and 375 px, empty and with a site and a wait, it checks:
  - WCAG AA text contrast against the solid background behind each text (gradients are not judged);
  - no sideways scroll;
  - a visible focus ring on the first Tab stops;
  - no running animation with reduced motion.

## Found and fixed in this pass

- `--color-faint` `#6c727c` failed AA on panels (3.2–4.2:1). It is now `#858b94` (4.5–5.9:1).
- The primary button's white text on ember was 3.56:1. The text is now near-black, 5.69:1. The ember token `#e8592c` is unchanged.

## Found and fixed while building (see the ledger rulings)

- Alert notifications opened nothing: the service worker allowed only `/app/watches` links, while the Worker sends `/app/waits/…/alert/…`.
- Owners couldn't save a listing category: the web API answered 405 to PUT.
- Compare called a just-added site "no live data" before its actions were read.
- Discover pushed the page sideways on phones, which hid Import.

## Screenshots

`<width>-<empty|data>-<page>.png`, for example `1440-data-wait-detail.png` and `375-empty-dashboard.png`. Taken with `EVIDENCE=1 npm --prefix web run e2e -- e2e/refine-a11y.spec.ts`. The site's data is the fixture shop and the example is VoltParts' public dashboard fixture.

## Feature map

`docs/mockups/2026-12-15-refine/feature-map.md`, "Final mapping in the built app": every row is ticked with its page and test, and three rows carry a recorded difference.
