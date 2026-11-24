# Plan 1 evidence: W3GENT foundation (23 Nov 2026)

Production: https://w3gent.vercel.app · Worker: w3gent-api (Cloudflare, D1 `w3gent`) · runtime pin e342997

| File | What it shows |
|---|---|
| `smoke-live.txt` | 10/10 live checks: public agent files with CORS, 4-agent network, own free router, runtime, `/app` CSP `frame-ancestors 'none'`, httpOnly/Secure/SameSite=Lax workspace cookie, spoofed workspace header refused |
| `check-partner.txt` | Cognizant's `check_partner.mjs`: "OK: https://w3gent.vercel.app/w3gent can be called from other sites." |
| `app-agent-answer-production.jpg` | Fresh browser on production, real model (free NVIDIA route): the agent's answer names the same workspace id the Overview shows, plus its real activity entry. The trace showed `front_coordinator` → `network_specialist` → `website_get_workspace_state`. |
| `app-before-contrast-fix.jpg` | The same check before the fix: answer bubbles were unreadable (contrast 1.03:1). Fixed in `fix(web): readable dark chat bubbles`, now pinned by a browser test (≥ 4.5:1). |

Automated: `npm test` (root 5, Worker 28, web 31) and `npm --prefix web run e2e` (8 browser tests on a deterministic stub model: delegation with real workspace state, no cookie or backend key reaching the model, cookie-blocked message, backend-down keeps public files, quota reason in chat, landing without CSP violations, bubble contrast).
