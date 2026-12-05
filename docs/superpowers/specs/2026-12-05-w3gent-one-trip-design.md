# One trip across two shops: "Fix my Pixel 7a screen" (design, 5 Dec 2026; awaiting the owner)

**Why:** VoltParts and Mendwell exist to prove the agentic web works across separate websites. A new visitor today only sees a wait on a practice battery at one shop.

**What:** one guided page with six steps. Each step is the real feature, not a copy of it. A step can be skipped; the page remembers where you are.

| Step | You do | You see | Proves | Built already? |
|---|---|---|---|---|
| 1 Connect | Allow each shop | Both added, with what they declare | Two independent sites | Yes (import) |
| 2 Verify | Press Check | File checks and one live test, step by step | They conform | Yes (checks, trace) |
| 3 Ask | Press "Ask both shops" | Who asked whom, then labour, free times, part price and stock | Cross-site agents and tool calls | Partly (agents yes; the result view no) |
| 4 Watch | Start waiting for the screen | Waiting; works with the tab closed | Background watching | Yes (watches) |
| 5 Act | Book a slot on Mendwell; reserve the screen on the alert | The shops' own windows, two receipts | Your approval, real receipts | Yes (shared actions) |
| 6 Reuse | Copy the embed | VoltParts' live stock on another page | Reuse | Yes (shares) |

## Step 3 rules (from a live test, 5 Dec)
Three runs on production with the free model: both shops answered fully in 26 s; both answered but asked for a date (55–94 s, my clicks included); one run failed at 43 s with replies cut off and five consent cards.
- Send a fixed question that includes a date.
- Show one row per shop: answered, or didn't, with **Retry**.
- Price, stock and free times shown as facts come from each shop's public data, read by code. The agent's words are shown as its words.
- At most one consent card per shop.
- Find why replies are cut off before building the view.

## Practice parts
Remove the DEMO- parts from the journey; use the real sold-out screen `SCR-PXL7A-01`.
- A labelled button, "Restock for this demo", asks VoltParts (with W3GENT's existing key) to set it to 3 for ten minutes.
- It returns to 0 only if nothing else changed it (an owner's admin change wins).
- Same limits as today; if it is already in stock, say so and offer to reserve.

## Edge cases
| Case | Behaviour |
|---|---|
| Consent declined | That shop is skipped and named; the other still works |
| Model busy or limit reached | Facts still shown from public data; say the agents didn't answer |
| Pop-up blocked | A link that opens the shop's window |
| No free slot on the date | Offer the next date with one |
| Phone | One step per screen |

## Success
A first-time visitor reaches a receipt without help in under 5 minutes, and can say that two different sites' agents answered. Step 3 gives a full two-shop answer in at least 9 of 10 runs (today 2 of 3).

## Not in this step
New shops, payments, free-form errands.
