# Chat built on tools, not prompts (design, 7 Dec 2026; the own-screen part was rejected)

**Decision, 8 Dec (owner):** keep the runtime's own chat screen, as the official guide mounts it; its consent and write review stay. Kept from this design: short prompts, rules in code, cards from tool results through the runtime's own widgets, and the live evaluation.

**Why:** today facts, rules and UI live in long system prompts, plus 10 build-time patches to the runtime's chat UI. The free model often ignores the prompts, and the UI looks like a developer console.

## What a live run showed (7 Dec, 8 cases)
6 passed. Seen in the screenshots: the reply repeats what the buttons show; internal fields (SKU, "Revision: 3"); large permission cards with token estimates; "19 website actions connected"; a booking window opened straight from a tapped time; Hinglish got no picker.

## Shape
| Layer | Owns | Not |
|---|---|---|
| Model | Understanding the request, choosing a tool, one or two warm sentences | Dates, money, UI layout, safety rules |
| Tools (code) | Shop data, today's date, what this chat already booked, watches | Wording |
| Policy (code) | Consent, one booking per item, explicit approval before any window, honest "not allowed" | Anything in a prompt |
| Views (React) | Cards drawn from typed tool results | Guessing from reply text |

- **W3GENT draws its own chat** on the pinned runtime's engine (`Engine`, `TraceBus`), which still runs the agents in the browser. The runtime's `ui.js` and our UI patches are no longer used.
- **One UI tool:** `show(view, resultId)`. The model only says which view; the data comes from the stored tool result, so a card can't invent a price or a slot.
- **Views:** time picker, product card with quantity, repair list, comparison table, watch confirmation, receipt.
- **Currency, dates, stock** are formatted by the views from the result's own fields.
- **Prompts** shrink to the agent's role and tool choice (target under 600 characters each).

## Cards
```
Mendwell · Battery replacement        VoltParts · OnePlus 11 battery
Tue 8 Dec · ₹549 · 45 min             ₹1,390 · 9 in stock
[ 09:30 ]  [ 16:30 ]                  [ − 1 + ]  [ Review reservation ]
```
A tap fills a summary with one **Confirm** button; only Confirm opens the shop's window.
Permission is one line: "Ask Mendwell? [Allow] [Always] [No]".

## Testing
`web/scripts/eval-chat.mjs` runs real conversations on a deployed site, taps cards, never completes a booking, and screenshots each turn. 16 cases (typos, Hinglish, sold out, off topic, follow-ups, decline). Done means each case passes 9 of 10 runs and the screenshots are reviewed.

## Order
1. Tools, policy and the 16 cases. 2. The new chat with time, product and receipt views. 3. Other views, then remove the old patches.

## Risks
- Conformance: the agents must still run in the browser on the pinned runtime; the existing conformance tests stay.
- The free model may still choose the wrong tool; that is measured, and a stronger model remains an option.
