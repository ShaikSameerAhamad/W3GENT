# The waiting front door: evidence

**Design:** `docs/superpowers/specs/2026-12-04-w3gent-waiting-front-door-design.md` · **Plan:** `docs/superpowers/plans/2026-12-04-w3gent-waiting-front-door.md` · **Mockups:** `docs/mockups/waiting/`

**Deployed 4 Dec 2026:** VoltParts D1 migrations `0003`, `0004` (restore bookmark before them: `00000d3f-00000000-00005137-bf7fe0641f2063b6731ed310fe4a67d2`); `w3gent-voltparts-api` `b177002f` (rollback `b042beea`); the VoltParts site; `w3gent-api` `13c7445b` (rollback `3502abaa`); https://w3gent.vercel.app. New secret `DEMO_RESTOCK_KEY`, the same value on both Workers. Mendwell unchanged.

## What shipped
- A new visitor's `/app` asks **What are you waiting for?**: two demo examples, your own site, and the owner's door.
- One journey: confirm, waiting (live), alert, the seller's window, receipt.
- VoltParts demo parts that restock on request (W3GENT only) and sell out again after 10 minutes.
- Daily step counts: door, pick, start, alert, confirm.

## Checks
- Unit tests: root 8, Worker 463, web 344, providers 168.
- Browser tests: 118. One full run on the fixed code had 109 pass and 9 fail, all tests still expecting the old first screen; after updating them, the affected files passed 72/72. CI runs the whole suite on the PR.
- Live: smoke passes; restock without the key or from a browser is refused (403); demo parts are not in VoltParts' catalogue.
- Live journey in a browser: first screen, consent, "Now: 0", Start, Restock, alert about a minute later with a recheck ("still 3") and **Reserve on VoltParts**.
- [Phone screenshots, local](local-journey-phone.png).

## Fresh review
No critical findings. Eight important ones fixed with tests: restock now needs a key only W3GENT holds; a wait that started already in stock can still alert; a confirmed demo wait stops; "gone again" goes back to waiting; the own-site path uses its own words; a free repair slot offers booking instead of waiting; load errors can be retried.

## Needs the owner
- Press **Reserve on VoltParts** in your own browser, confirm with test details, and check the receipt (the built-in browser blocks the pop-up).
- Watch five new people try it (target: 4 reach a receipt unaided, under 3 minutes).

## Known limits
- **First visit is slow:** about 30 seconds from Allow to "Start waiting" in the built-in browser (site import, runtime load, bridge). The design's 30-second goal is not met yet.
- Ten demo parts are shared; two visitors can get the same one.
- Pushes are capped at 3 a minute; the page updates without them.
- The repair-slot example usually has a free slot, so it offers booking, not waiting.
- The landing page is unchanged.
