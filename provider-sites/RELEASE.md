# Release: provider foundation (23 Nov 2026)

## Production now

| | Deployment / version |
|---|---|
| VoltParts site | `dpl_bq3KSybA418KUx9EHVWdFr1Jd4Cq` |
| Mendwell site | `dpl_AbzLJaJWs1hZqvHwtprNoKDmehXq` |
| NVIDIA relay | `dpl_BRozDRXiZdv2FS8GQq1psk38K85R` |
| Worker `w3gent-voltparts-api` | `8c126425-4225-4fea-9c73-6dc4efeedad0` |
| Worker `w3gent-mendwell-api` | `b4433785-a461-4835-892a-4ebd4ed6ed7c` |

Replaced: sites `dpl_7pwwRZiJ8GeKo8E2uoJ86gq2cgLx` / `dpl_3vNWkn64rdsReGiVnwZg5n6MLeVK` and relay `dpl_GsLw3SnqKj8Ehikie7pZVo5FU957`. These used the retired secret, so they can't serve the API any more.

## Data

- D1 restore bookmarks taken before migrations:
  - voltparts `00000023-00000000-0000512c-44e617c8be589e79cb6632a849d9b841`
  - mendwell `0000001b-00000000-0000512c-8ed98b477a9e6d2a77a6309fff617a58`
- Row counts before and after `0001_baseline` + `0002_foundation`: VoltParts 8 parts, 3 reservations, 3 stock events (all now `source='reservation'`), revision 4; Mendwell 1 appointment. All unchanged.

## Secrets

- The plain-text `BACKEND_SECRET` that both Workers shared is gone. Each site now has its own encrypted `BACKEND_KEY`, which matches that site's Vercel `BACKEND_AUTH`.
- `NVIDIA_API_KEY` and `ADMIN_PASSWORD` were set by the owner; `ADMIN_SESSION_KEY` was generated.
- A direct Worker call without the key returns 403.

## Evidence

- **Unit and conformance tests:** `npm test` gives 121/121, and the relay gives 12/12. This includes Cognizant's linking harness, cases L2–L9 run in both directions between the two sites.
- **`smoke-live.mjs` on production:** all 26 checks pass.
  - Public files have CORS.
  - The shared writes are published.
  - Admin refuses requests without a session.
  - The free AI refuses foreign origins and lists only the free model.
  - Exactly one CSP is sent per path: `frame-ancestors 'self'` on `/`, none on `/bridge`, `'none'` on `/admin`.
  - `check_partner` passes both ways.
  - No secrets appear in 23 responses.
- **NVIDIA tool calling:** a streamed `website_get_parts_catalog` tool call came back with `finish_reason` `tool_calls`, in 2.9 s, through Vercel → Worker → NVIDIA.
- **Production browser check, with no key set:**
  - "Is the Google Pixel 7a battery in stock, and what does it cost?" made 3 free-AI calls plus `/api/compatibility` and `/api/quote`.
  - Answer: 6 in stock, ₹1,250, with a product card.
  - The CSP blocks only Vercel's preview toolbar, which is not on production.
- **Admin page:** renders its sign-in form on production; unauthenticated API calls return 401.

- **Cross-site booking on production (owner-approved test data):**
  - In VoltParts' chat: "book a battery replacement for my Google Pixel 7a at Mendwell on 2026-11-24 at 14:00".
  - The consent card named Mendwell Repair and its host, and showed the request with no personal details. No request went to Mendwell before Allow.
  - After Allow, Mendwell's manifest, network, links and bridge loaded, and its agent called the shared `book_appointment`.
  - Mendwell's own window showed the summary (labor ₹549). The test details were typed there, then "Book appointment" → receipt **MW-B66C1B52**, with a link, kept on screen until Close.
  - D1 has the row (battery, PXL7A, 2026-11-24T14:00:00, test email, 64-character proof). The slot now shows as unavailable.
  - VoltParts' chat has the reference but neither the name nor the email.
- **Bug found by that test and fixed:** a confirmed booking also showed the old "not booked yet" hand-off card. flow.js now skips the card when the reply has a Mendwell reference. Redeployed; all 26 smoke checks pass.

## Owner checks and follow-ups

- **Admin sign-in and a stock change:** done by the owner on 23 Nov.
- **Test appointment MW-B66C1B52 (2026-11-24 14:00)** is real test data and is left in place, because there is no cancel feature.
- **Booking window restyled** in each site's design: summary rows, labelled fields with inline errors, and the receipt reference in a ticket stub with a close countdown. Checked at 520 px and 360 px, including the error state and reduced motion.
