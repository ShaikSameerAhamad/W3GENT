# Open the chat, share the fixes, watch real shops (design)

8 Dec 2026. Status: **approved by the owner (8 Dec).** Deadline 11 Jan 2027 16:00 UTC.

## Why

The challenge is about an open web, and judges score tools shared with the community. Today W3GENT's chat reaches only our two shops, our runtime fixes help only us, and number watches work only on shops that publish our file.

## Goals

1. The chat can ask any agentic site the visitor chose, with consent.
2. Other sites on the official runtime can take our fixes.
3. A person can watch price or stock on a real shop that has set nothing up.

## Not goals

New checkers, directories, badges or receipt formats; replacing the runtime's chat screen; `peer_policy: open`; payments; shop plugins. Every existing feature stays.

## Constraints

- Spec MVP 0.3: consent before third-party contact; destination and arguments shown before a write; unknown outcomes never repeated.
- Runtime changes only through checked edits in `web/agent/patches/` (`patch-foundation.mjs` stays identical for the shops).
- No prompt stuffing: facts come from code. At most one new sentence per agent instruction.
- Free AI stays; bring-your-own-key stays easy to find.

## Build 1: chat reaches sites the visitor chose

**Approaches.** (a) `peer_policy: open`: model could contact anything, and tools are still fixed in the network file. (b) The runtime's "unlinked name" prompt: one site per fixed slot. (c) **Pick:** a "Use in chat" switch on a site already added to the workspace; a small edit adds those sites as partner tools for `network_specialist` only. Reuses the consent-first import and trust card.

- Up to 3 chosen sites, kept in this browser (`localStorage`, no new table).
- Consent card shows the **whole** request for chosen sites, because a stranger's earlier reply could try to make the model send workspace details.
- A change by a chosen site is confirmed on W3GENT's page first, then in that site's window. VoltParts and Mendwell behave as today.
- W3GENT's own changes are all `irreversible`, so they already need a card.
- Most strangers will be read-only: they share writes only with callers they list.
- Failure: "That site did not answer" with the reason; the rest of the chat works.

## Build 2: share the fixes

**Approaches.** (a) A hosted service: cost and abuse fall on us. (b) A fork of the runtime: nobody switches. (c) **Pick:** `community/runtime-fixes/`, a script that applies checked edits to the official runtime at a pinned version, used by W3GENT's own build so it cannot rot.

Contents: no repeated write; a decline stays declined; loose UI from small models is repaired; "tomorrow" becomes a date (time zone is a setting); a partner's write is confirmed on the caller's page. Not included: our pickers. Small pull requests upstream are drafted for the owner to send.

## Build 3: watch a shop that has published nothing

**Approaches.** (a) Read any page's HTML: fragile, easy to be wrong. (b) A shop plugin: needs the shop. (c) **Pick:** WooCommerce's public Store API (no key). **Unverified until the first task checks real shops; if price and stock are not usable, stop and tell the owner.**

- Paste a product page address; watch `price` or `in_stock`.
- Labelled "not declared by this shop"; checked at most every 15 minutes; at most 5 per workspace; a block list for shops that ask.
- If the shop publishes our file, the file wins.
- The alert opens the shop's own product page. **No receipt**, and the screen says so.

## Measured by 11 Jan (hopes, reported honestly)

Outside sites that answered in the chat; another site using the fixes or a merged pull request; watches on real shops by people other than the owner.

## Order and size (estimates)

Build 1: 4–6 days. Build 2: 3–4. Build 3: 5–7. Then freeze, test, record. If time runs short, cut from Build 3.
