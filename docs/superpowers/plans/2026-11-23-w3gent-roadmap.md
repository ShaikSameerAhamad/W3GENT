# W3GENT build roadmap (hackathon release)

**Spec:** `docs/superpowers/specs/2026-11-23-w3gent-design.md` (approved 23 Nov 2026).

The design covers several subsystems, so it's built as six plans in order. Each one ends with working, tested, deployed software; later plans extend the same code and records. A plan is written in full only when the one before it is done, so it can build on what actually exists.

| # | Plan | Ends with | Design sections |
|---|---|---|---|
| 1 | **Foundation**: `2026-11-23-w3gent-01-foundation.md` | `w3gent.vercel.app` live as a conforming agentic site: manifest, network, pinned runtime, four agents with real read actions, free AI, per-browser workspaces, activity, app shell, deterministic-router browser tests | 2.1–2.3, 2.8 (start), 5, 7.1–7.5, 7.9 (start) |
| 2 | **Discover, verify, connect**: `2026-11-24-w3gent-02-discover-verify-connect.md` | Import by URL / official directory / NANDA, consent, validation and distinct failures, read-only graph, live test with trace, connections and export, draft→confirm write actions, MVP §6 peer checks (key isolation, private context, cycle, over-budget, denied origin) | 2.4–2.5, 7.3, 7.6, 7.10 |
| 3 | **Reuse** | Capability records, the reuse/watch declaration schema in `community/`, provider declarations and W3GENT in providers' allowed callers, share links, embeds with `frame-ancestors`, revocation, ownership verification, separate-origin embed test page | 2.6, 2.9 (part), 7.7, 7.12.1–2 |
| 4 | **Watches** | Watch drafts from declared feeds, Cron checks with the SSRF guard, false→true dedupe, Web Push (+ optional email), alert → recheck → provider window → `action_attempt`, stale/cancel/unknown paths | 2.7, 7.8 |
| 5 | **Called by others** | W3GENT's bridge (`list_public_watchable`, `start_watch`), Mendwell calling W3GENT, `check_partner` both ways, provider redeploys in documented order | 7.4 (callable), 7.12.3–4 |
| 6 | **Hardening and submission** | Full Playwright and a11y matrix, CSP review, `docs/evidence/`, conformance report, `TRACK_H_STATUS.md` complete, README/judge guide, community pieces published and the §7 discussion post, screenshots, video prep, final production smoke, release tag | 2.9–2.10, 7.10–7.11 |

If every gate passes early, the agentify workspace (design §3) gets its own brainstorm and plans after Plan 6.
