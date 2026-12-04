# The waiting front door (design, 4 Dec 2026; awaiting the owner's approval)

## Intent
W3GENT is **the agentic web that waits for you**. One obvious start, one complete journey, with the owner door clearly visible. It targets the two weak judging scores: a coherent product, and a real problem for a real audience.

## Goals
- A new visitor starts a wait in under 30 seconds and reaches a receipt in under 3 minutes, unaided.
- Owners see their door without hunting.
- At least one provider not built by us appears as an example.

## Not goals
Reading ordinary web pages; accounts or email; payments; Plan 8; new protocols. No existing feature is deleted.

## Approaches considered
1. Waiting only first, owner link small. Most focused; hides owners.
2. Two equal doors. Fair; makes a visitor choose before seeing value, and the owner side is empty on day one.
3. **Middle way (chosen by the owner):** one main action, waiting; a clearly visible owner section under it.

## The first screen (`/app` for a new visitor)

```
What are you waiting for?
Pick one. W3GENT keeps checking, even with this tab closed.

[ Try it now ]  Pixel battery back in stock          VoltParts · demo, about 1 minute
[ Repair slot ] A repair slot within 2 days          Mendwell · demo
[ Surplus food] Bread ready for pickup               shown only once that shop publishes its file
[ Your own  ]  Paste a site address ___________ [Look]
────────────────────────────────────────────
Run a site? See who is waiting for you.   [ Add your site ]
```

- The owner section holds today's owner onboarding (same import, consent and errors).
- Returning visitors keep today's rules: verified site, else Inbox, else followed site. The nav gets **Wait for something**, which opens this screen.
- Every example is shown only if its provider's declaration and feed read correctly now. Demo examples say "demo".

## The journey

| Step | What the person sees |
|---|---|
| 1. Pick | The item and its current value: "Now: 0 in stock." |
| 2. Confirm | "We check every minute, even with this tab closed. Nothing is reserved." Optional "Alert me in this browser". **Start waiting** |
| 3. Waiting | A live page: last check, value seen, next check. For the demo item only: **Restock it (demo)** |
| 4. Alert | The page changes by itself (push too, if allowed): "Back in stock: 3. Checked 14:02." **Reserve on VoltParts** |
| 5. Confirm | The existing recheck, then VoltParts' own window. "Use any test name and email." |
| 6. Receipt | The provider's reference, with **See your receipt** and **Wait for something else**. Offer: "Also wait for a repair slot?" (the existing two-site watch) |

## The demo item
Real shop stock rarely changes during a visit, so VoltParts gets a small pool of clearly named demo parts (stock 0 by default). **Restock it (demo)** sets one to 3 for a few minutes, then it returns to 0 by itself. Each new demo wait takes a pool item that is at 0, so visitors don't disturb each other. The button is rate-limited and can touch only demo parts. Everything else (check, alert, window, reservation, receipt) is the real path.

## Edge cases
| Case | Behaviour |
|---|---|
| Notifications blocked or unsupported | No nagging; the page updates and the alert is in the Inbox |
| Condition already true | "It's available now": offer the action, or wait for the next time |
| Provider unreachable | "Couldn't check just now", last good value with its age; never "not available" |
| Pop-up blocked | A button the person presses to open the provider's window |
| Window closed or answer lost | "Unknown. Don't retry; check your receipts." |
| Pasted site has no watchable data | "This site doesn't publish data we can watch yet. Send its owner this link." (`/watchable`) |
| Site not agentic or unsafe address | Today's plain sentences |
| Cookies blocked | Say so before the first pick |
| Item taken before confirming | "It's gone again. Still waiting?" |
| All demo parts busy | Say so and offer the repair slot example |

## Words
- Heading: **What are you waiting for?**
- Waiting: "Waiting for you. You can close this tab."
- Alert: "It's back. Confirm on VoltParts."
- Receipt: "Done. VoltParts' reference: …"

## Navigation
For someone with no verified site: Wait, Inbox, Receipts, then **More** (Discover, Compare, Activity, Settings, Docs). Verified owners keep today's navigation.

## Safety and limits
Unchanged rules: consent, no action without the person, private data stays put. Watching many visitors on one feed costs one fetch. Push sends are capped at 3 a minute today, so the journey must work without push; raise the cap only after measuring. The waiting page refreshes every 10 s, and the per-read `last_seen` write (deferred minor M6) is fixed in this work.

## Success
- Daily counts (no personal data): door seen, example picked, wait started, alert seen, action confirmed.
- Five people who haven't seen it: at least 4 reach a receipt unaided, median under 3 minutes.
- Qualitative: can they say in one sentence what W3GENT does?

## Real audience (owner's work, alongside)
- Ask Second Helping's builder to publish `w3gent.json` (their shops' feeds already fit by shape; untested). Their town is fictional: it proves a second builder, not real demand.
- Find one real local business with changing stock or slots.

## Left to the builder
Pool size and demo window, component structure, and the landing page (its wording "Launch Studio" stays; its long loading screen is a separate question for the owner).
