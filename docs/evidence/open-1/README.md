# Open 1 live trial, 8 Dec 2026

The chat on https://w3gent.vercel.app asked 10 outside agentic sites one read-only question each. Each site was switched to "Use in chat" (at most 3 at a time). No forms were filled and nothing was written on any site.

Deploys: dpl_8QayrWCSqL77itYvMdJSAKLxvcZp first, then dpl_8qKgBUbKyo8PG6aYvnubkr2GTn6Q (current, adds commit 455b741). Rollback target: dpl_3NPG3macv9QZraAasMsDy1jmyQtX. Live smoke: [smoke-live.txt](smoke-live.txt).

Every site showed a consent card with the whole request and no "Always allow". Every one answered after Allow.

| # | Site | Question | Result |
|---|------|----------|--------|
| 1 | Agent Atlas | Which agentic sites help with travel? | Answered with its directory. Failed before fix 455b741: the front agent didn't know about chosen sites. |
| 2 | Deadline Desk | Upcoming deadlines | Answered with its live board. Its listed vercel.app network URL answers 402, so the pages.dev copy was used. |
| 3 | Recalled? | Is the Rock 'n Play Sleeper recalled? | Answered on retry ("Yes", with CPSC notices). First try: the site answered, but our specialist's next free-model call took 57 s and returned empty text, so the visitor saw "didn't return a clear answer". |
| 4 | Endpoint Primer | What does a hazard ratio of 0.7 mean? | Answered, with source. |
| 5 | Rayo | Which open agentic sites help plan a trip? | Answered with 3 sites. |
| 6 | Pricing Beacon | Input price per million tokens for Claude Haiku | Answered. The site's own agent also asked to reach pricing-beacon-mcp.vercel.app; that second card is titled "Destination service" and offers Always allow (a partner's own hop, not a chosen site). |
| 7 | Lantern Lane Guide | Which stalls have vegetarian dishes? | Answered, with hours and diet notes. |
| 8 | Harborlight | How long can I borrow a book? | The call worked. The site said it has no lending records, and the chat passed that on honestly. Nothing was reserved. |
| 9 | Readout | How long does a standard FDA review take? | Answered, with FDA sources. |
| 10 | World Wide Agentic Web | What is the challenge about? | Answered (about 70 s). The runtime's status line names it from the URL path ("Wp Content Plugins Wwaw…") instead of the chosen name. |

Result: 10 of 10 reached; 9 gave a full answer; 1 (Harborlight) honestly said it couldn't. Open issues found: the empty free-model reply, the vague "Destination service" title, and the URL-path status name.
