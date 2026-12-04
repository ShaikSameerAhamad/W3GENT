# Waiting front door: build plan (spec: ../specs/2026-12-04-w3gent-waiting-front-door-design.md)

Tests first in every task; commit per task. No deploy without the owner's OK.

## UX refinements over the mockup
- One tap from the first screen to a single confirm screen; no separate "pick" step.
- Progress shown as words: Waiting · Alert · Confirm · Receipt.
- The seller step hides action names and prefilled fields; one button.
- One consent card, naming the provider, at the first "Start waiting".

## Tasks
1. **VoltParts demo parts** (`provider-sites/backend-worker`): migration `0004_demo_parts.sql` (10 parts `DEMO-PXL7A-01..10`, category Demo, stock 0); kept out of catalog and compatibility lists; in the public feed; `POST /api/public/demo-restock {sku}` (demo parts only, limited) sets 3; stock returns to 0 after 10 minutes, applied on the next read. The site proxy allows that one route cross-origin from nowhere but a server (no Origin).
2. **W3GENT Worker:** `POST /watches/:id/demo-restock` (own watch, allowed demo origin, `DEMO-` item; makes the watch due now); `POST /stats/step` for daily counts.
3. **Web:** `/app/wait` (first screen), `/app/wait/new` (confirm), `/app/wait/[id]` (waiting, alert, confirm, receipt); front door and navigation; proxy routes.
4. **Browser tests** on the fixture shop, phone width included.

## Spec notes
- The "also wait for a repair slot" offer starts the repair-slot wait; combining the two stays on the Watches page.
- Minor M6 (a write per read) is already fixed.
