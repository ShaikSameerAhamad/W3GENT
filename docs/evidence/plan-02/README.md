# Plan 2 evidence: discover, verify, connect (24 Nov 2026)

Production: https://w3gent.vercel.app · branch `feat/w3gent-discover`

| File | What it shows |
|---|---|
| `smoke-live.txt` | 13/13 live checks: Plan 1's checks plus both provider partners allowed, the official directory (20 entries) and NANDA Index search (20 results) |
| `check-partner-w3gent.txt`, `check-partner-voltparts.txt` | Cognizant's `check_partner.mjs`: both "can be called from other sites" |
| `01-consent-card.jpg` | W3GENT's consent card names the exact origin before it reads VoltParts' files; nothing is sent first |
| `02-voltparts-declared-graph.jpg` | VoltParts imported by bare address; graph and edge table built only from its own files (front agent → specialist, Mendwell peer, five website actions) |
| `03-voltparts-live-test-passed.jpg` | Live test on the real model: VoltParts' network ran in this browser; step trace; status `tested` |
| `04-deadline-desk-live-test-passed.jpg` | A third-party site from the official directory (Deadline Desk), imported and live-tested with no W3GENT code for it |
| `05-chat-runtime-consent-voltparts.jpg` | W3GENT's chat agent asks to contact VoltParts: the runtime's own consent card with the exact request text |
| `06-chat-voltparts-answer.jpg` | After Allow, VoltParts' network answered in this browser: BAT-PXL7A-01, ₹1,250, 6 in stock — matching VoltParts' live feed at that moment (`stock: 6, price: 1250`) |
| `07-chat-lists-sites.jpg` | W3GENT's agent lists the three imported sites and their status exactly as the Sites page shows them |

Also on production: Mendwell imported by address and live-tested (passed); the connection VoltParts → Mendwell prepared (export matches VoltParts' real `allowed_peers`) and saved after confirmation.

Found and fixed during this check: W3GENT's frame-src blocked partner bridge pages, so a third-party site with a bridge (Deadline Desk) timed out; it now loads bridges of approved https sites (test `partner bridge pages of any approved https site may load in a frame`).

Automated: `npm test` (root 5, Worker 48, web 71) and `npm --prefix web run e2e` (21 browser tests against fixture sites on seven origins: consent-first import, denied consent sends nothing, distinct failures, live test with trace, cookie and key never reach a partner, cycle / over-budget / denied origin fail visibly, connection export, names render as text, honest directory/NANDA failures, plus Plan 1's 10).

## After the final review (24 Nov 2026)

A fresh reviewer found one critical and three important gaps, plus one minor re-graded to important. All five are fixed with tests that failed first, and the fixes are deployed:
- **Sites hosted under a path** (9 of the 20 official directory entries, all on GitHub Pages) now import. Verified on production: Plainly (`plainly_document_helper`) and Agent Customs (`agent_customs`) imported from the directory.
- **Redirects:** imports refuse redirects without following them. A live test first re-reads the site and refuses a network that changed since import.
- **Write limits:** per-workspace daily budgets for site, test and connection writes, a 200-site cap, and the latest 20 tests kept per site.
- **Deadline:** after the 60-second deadline, a live test can't ask for consent or add steps.
- **Stale status:** re-importing a changed network resets the status to `declared`.

Production deploys now run from the repo again: commits are authored as the Vercel account's email. The execution ledger, with every ruling and the deferred minors, is in `ledger.md`.
