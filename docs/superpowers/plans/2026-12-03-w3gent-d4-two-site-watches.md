# Watches across two sites (differentiator 4): design and plan

Approved by the owner on 3 Dec 2026.

**Goal:** one alert when conditions on two providers' declared feeds are both true, then a two-step plan in each provider's own window with both receipts.

## Decisions
- A pair is two ordinary watches sharing `pair_id`. Neither alerts alone. When both become true together, each gets one event; the first pushes once and appears in the Inbox, the second is linked to it and silent. Receipts and action attempts then work unchanged, one per step.
- It alerts again only after one of the two has been false and both are true again. A stale or failing side counts as not true.
- Pause, resume and delete act on both. Pairs are created only inside W3GENT, from two different providers, with one cadence.
- Step 2 is never forced. Each step rechecks right before it offers the window.
- Mendwell publishes `/api/public/slots.json` (per repair service: `days_to_next_slot`, 99 when none) and declares it watchable, follow-up `book_appointment`.

## Review focus
- Only one side true, or one side stale, paused, withdrawn or failing: no alert.
- Overlapping cron runs: one alert per pair.
- Deleting or forgetting removes both and their events.
- The second step already done or the first cancelled: the page still reads correctly after a reload.

## Tasks
1. Mendwell feed, proxy route, declaration (and manifest block and community example).
2. Worker: migration `0017`, `POST /watch-pairs`, pair evaluation, one push, inbox, pause/resume/delete.
3. Web: "Watch two things together", pair on the watch card, two-step alert page, docs, testing guide.
4. Review, deploy, evidence, PR.
