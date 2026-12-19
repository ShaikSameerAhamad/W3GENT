# Live feature test, 18-19 December 2026

Tested on the production sites, in Chrome and headless Chromium. The free AI answered the chats.

| What | Result |
|---|---|
| Watch from chat, alert, reserve, receipt, check with provider (Chrome) | Pass: VP-31E43CD8, "Provider confirms: reserved". The shop's window was opened as a tab so it could be driven; the pop-up form opened too but was not completed |
| 22 W3GENT pages and 3 shop pages, 1440 and 375 px | Pass: 200, no console errors, no sideways scroll. `/app/kit-preview` is 404 by design (test builds only) |
| W3GENT chat: one question to both shops | Pass: 53 s, asked before contacting each shop |
| VoltParts and Mendwell chats | Pass: 10 s and 16 s, with stock, price and slots |
| MCP tools/list, Agent Card, check API, badge, index.json | Pass |
| Refusals: cross-origin writes, no workspace, unknown part, stock out of range | Pass: 403, 401, 404, 400 |
| Light load: 40 requests to each of 5 addresses, 10 at a time | 200 of 200 answered 200; slowest p95 1.0 s (VoltParts stock feed) |
| Official Stage 1 check, all three sites, no AI key | Result: PASS (outputs beside this file). The real-model request was skipped |
| Service worker in Chrome | Registers |

## Found and fixed

1. "Tell me when ... back in stock" went to the wrong agent.
2. The dashboard always said "0 of 9 checks pass".
3. The alert of a watch started in the chat offered no action.
4. Reloading W3GENT while the shop's window was open lost the receipt and offered Reserve again. It now warns, then locks the alert as unknown.
5. The alert's quantity started empty; now 1.
6. Broken JSON sent to a shop's API answered 502; now 400.

## Not tested here

- Push on a real phone, and the official check with a real AI key (owner).
- A new booking on Mendwell (an earlier one, MW-7416FC36, is from 7 December).
