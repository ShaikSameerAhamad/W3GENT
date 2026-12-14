# Differentiators 1, 2 and 6: live checks, 14 Dec 2026

Run by Claude on production. The VoltParts admin was used in the owner's own Chrome, after the owner signed in; Claude never typed the password. The W3GENT side ran in the Claude app's browser, in a fresh workspace.

## 1. Who's waiting: passes

The VoltParts admin panel "Who's waiting on W3GENT" shows:

> BAT-PXL7A-01 · 3 watching · fewer than 3 joined today · Other conditions · 3 · Started from: W3GENT 3

It shows counts only, and anything under 3 shows as "fewer than 3".

## 2. Installable inbox: passes, except a push on a real phone

The check ran in Playwright Chromium with an Android Pixel 7a user agent, against https://w3gent.vercel.app/app/inbox:
- The service worker is `activated`, with scope `/`.
- The manifest has name W3GENT, display `standalone` and start_url `/app/inbox`. Its icons are 192, 512 and 512 maskable, and all answer 200.
- Offline, `/app/watches` shows the offline page "You're offline … Your watches keep running on W3GENT's server" ([06](06-offline-page-live.png)).

The Claude app's own browser refuses to register service workers ("An unknown error occurred when fetching the script"), while `/sw.js` is served 200 with `Service-Worker-Allowed: /`. That's a limit of that browser, not of W3GENT.

Still the owner's: install on an Android phone and receive a real push.

## 6. Receipts wallet: passes

1. Watch `wat_e0f06eb9af8c` was set on the Pixel 7a battery.
2. Claude set the stock to 0 in the VoltParts admin. The watch read "0 in stock".
3. Claude set the stock to 3. The watch alerted, "It's here … 3 in stock · VoltParts, 06:46 PM", and rechecked: "still 3".
4. The owner clicked Reserve, because the app browser opens the provider's window only from a person's click, and confirmed with test details. VoltParts' reference is **VP-FAB3CBCB**.
5. On /app/receipts, the receipt reads "Reserved 1 × Pixel 7a replacement battery (BAT-PXL7A-01), total ₹1,250. No payment collected", from a watch alert.
   - It shows the evidence seen at confirm: stock 3, revision 11, source time 2026-12-14T13:16:53.278Z, declaration f959489c1b7e.
6. **Check with provider** gave "Provider confirms: reserved (checked just now)".
7. `/api/receipts/export` answered 200 JSON. It has `format`, `exportedAt`, `activityChainHead` and 1 receipt, whose check is `{result: "valid", providerStatus: "reserved"}`.

## Noticed in passing (not fixed here)

- The wait picker still labels the VoltParts and Mendwell cards "demo".
- The VoltParts admin still lists the 10 hidden `DEMO-PXL7A-*` rows.
- Who's waiting groups the battery watches as "Other conditions" rather than "back in stock".
- A first-run tutorial with "Skip tutorial" already exists, which looks like UI note 5.
