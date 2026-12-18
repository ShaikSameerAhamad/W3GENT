# W3GENT: spec re-check and competitor review (17 Dec 2026)

Sources: MVP spec Profile 0.3 (agentic-web `295c757`, 16 Dec), `docs/agentic_websites.md` (163 sites), the official check run on production, and the live W3GENT headers and files.

## 1. Spec re-check, W3GENT only

| Spec rule | W3GENT today | Evidence |
|---|---|---|
| §2 data-only network, ≥2 agents, front agent | Yes: 4 agents, front_coordinator | N3–N7 PASS |
| §3.1 grounded capability (site action) | Yes: 21 site actions | P3 PASS |
| §3.1 confirm writes/irreversible with destination + args | Yes: Review actions dialog | P4 PASS (6 actions) |
| §3.2 consent before contacting a peer | Yes | P5 PASS |
| §3.3 manifest, network, links.json, CORS | Yes | M1–M5, L1, N1–N2 PASS |
| §4 default router, no key needed | Yes: publisher-funded | P2 PASS via own router |
| §4 BYOK key only to router, never to peer | Yes | P6 PASS |
| §4 SHOULD: restrictive CSP, few third-party scripts | Yes: nonce CSP, HSTS, no-referrer | live headers |
| §5 no secrets in public files | Yes | F1 PASS |
| §5 observable execution | Yes: Agent activity tab, receipts | product |
| §6 stop invalid network, cycle, over-budget, denied origin visibly | Yes, tested | e2e discover.spec (4 tests) |
| §1.1 durable/background tasks need a hosted service | W3GENT's watch is that service | worker + push |

Optional extras present: `.well-known/agent-card.json` (A2A), `links.json`. Not present: `.well-known/nsdeploy/` (optional, not needed).

Verdict: no spec gap. Judges' batch run: PASS on 6 address forms; the root URL gets 0 WARN.

## 2. Competitors (163 listed sites)

**W3GENT, VoltParts and Mendwell are not on the list.** Every other team is. Crawlers (Gatehouse, Rayo, Agent Atlas, Pinned, Knot Verified) build their indexes from it.

Overlap by W3GENT pillar:

| W3GENT pillar | Crowd | Closest rivals | Our edge |
|---|---|---|---|
| Discover / verify / trust | Very crowded (~15) | Agent Atlas, Rayo, TrustDesk, Gatehouse, Pinned, Knot Verified, OpenWeb Trust Hub, AgentGuard, NandaSeal | Not the directory itself; it's what happens after: connect, share, watch |
| Cross-site actions (book, reserve) | Crowded (~20) | Shop Around, Trip Relay, Lotus Clinic/Pharmacy, Conveyor, OpenRFQ, **RepairLink + FixWorks + PartsLoop** (same repair + parts story as our shops, but read-only) | Our shops do real writes with confirmation and receipts |
| Durable watch → push → approve → receipt | **Nobody** | Nearest: RecallDesk (watchlist kept only in the tab), Steward (personal home page, no background), Knot Verified (scheduled sweeps of its own) | Spec §1.1 and §7 name this as the open gap; W3GENT fills it |

Strongest overall rivals for Stage 2 (Tech, Design, Impact, Idea): **Steward** (visitor-side agent, 9 partner sites, clean story), **Guild Street + Tally House** (multi-site + code arbiter), **Lot Trace Chain** (4 origins, real problem), **Shop Around + Open Stall** (real WordPress plugin, real shops), **Agent Atlas / Rayo** (ecosystem tools, count as community Impact).

## 3. Where W3GENT must be strong

1. **Lead with the watch.** It is the one thing no other team has, and the spec itself says it is missing. The video's first 20 seconds: "the browser forgets when you close the tab; W3GENT keeps watching, pushes you, waits for your yes, and keeps a receipt."
2. **Get listed.** Add W3GENT, VoltParts and Mendwell to `agentic_websites.md` (a pull request to the organizers' repo, the way every other team did).
3. **Openness.** The manifest is `peer_policy: closed` with only our two shops. Rivals like Shop Around and Steward talk to many independent sites. Show W3GENT watching a site we don't own (any listed site with a public read), or explain the closed list as a safety choice.
4. **Don't sell the directory.** Discovery/trust is the most crowded area; present it as the way in, not the product.
5. **Impact proof.** Judges may score from video and text only: show one real person's job (a part back in stock → push → approve → reserved, with receipt) end to end on a phone.
6. **Judge fit.** Ramesh Raskar leads NANDA: register in NANDA Index (owner). Babak Hodjat's spec §7 lists "durable tasks, background work, scheduling": quote it.
7. **Small things judges notice:** Otari feedback line, model_policy text, and the root URL (not `/app`) on Devpost.
