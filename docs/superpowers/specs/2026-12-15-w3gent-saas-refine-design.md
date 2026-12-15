# W3GENT SaaS refine: design

Date: 15 Dec 2026. Status: approved by the owner, 15 Dec 2026.
Visual source of truth: the approved mockup `docs/mockups/2026-12-15-refine/index.html` (open with the "mockup" launch config, port 4400). Feature source of truth: `docs/mockups/2026-12-15-refine/feature-map.md`.

## 1. Intent

W3GENT works, but it reads like a set of features. The owner wants it to read like a polished SaaS product that a first-time user or a hackathon judge understands in seconds, without losing a single feature.

Owner's words, 15 Dec: the real app "should be much enhanced version than this" (the mockup), with "real data" everywhere, "make no mistakes... its saas product".

## 2. Goals, non-goals, anti-goals

**Goals**
- Rebuild the web app's frame and every `/app` page to the approved mockup's structure, layout and copy, and go beyond the mockup in finish (section 8).
- Every number, name, status and time on screen comes from a real source (section 6). Where nothing real exists, the element is not shown.
- Keep every feature in the feature map. Old URLs keep working.
- A judge's first visit is empty but never blank: it teaches, offers one-click starts, and shows a real, read-only owner view.

**Non-goals**
- No new product features beyond the two data additions in section 7.
- No logins or accounts (unchanged decision until after the hackathon).
- The landing page (`/`), public dashboard (`/d/…`), embed (`/embed/…`), report and OAuth pages keep their current design, except where they link into the app.
- Plan 8 stays stopped.

**Anti-goals** (failure even if it "works")
- Any made-up, sample, seeded or placeholder number in production. "Demo" labels on data.
- A feature that existed before and can't be reached after.
- A loading flash: content that renders, disappears and re-renders, or a blank screen while data loads.
- Text that explains the UI to the reader ("what changed", "this section shows…").

## 3. Constraints

- Standing rules: run `npm test` from the repo root (root, `worker/`, `web/`); never edit copied runtime files except through `web/agent/patches/`; never commit secrets, `.env*` or `worker/.dev.vars`; update `TRACK_H_STATUS.md` each session; keep the icon's polygon coordinates unchanged in every SVG variant.
- Stack stays: Next.js 15 / React 19 / Tailwind 4 in `web/`, Cloudflare Worker + D1 in `worker/`, Vercel hosting. Fonts Inter and IBM Plex Mono.
- Privacy floors stay as built: demand counts have a minimum group size; no personal data to owners; nothing a person types is stored by Compare.
- Deploying needs the owner's OK (Worker first, then web, as documented).

## 4. Approaches considered

1. **Rebuild in place, frame first, then page by page (picked by the owner, 15 Dec).** New shell and design system, then each existing route rewritten to the mockup while its data hooks, API calls and tests carry over. Every step ships a working app. Cost: the old and new look coexist until the last page lands (on a branch, not in production).
2. **Parallel new app behind a switch.** Build `/app2` and flip at the end. Clean slate, but features are easy to drop silently and the two apps drift.
3. **Fresh rewrite.** Fastest-looking, highest risk of losing behaviour that today's tests and edge-case handling cover.

## 5. The design

### 5.1 Shell

**Sidebar (244 px, always the same on every page):**
- Logo: the coloured horizontal logo, 22 px high, centred in a 52 px bar aligned with the top bar. Add `web/public/brand/horizontal-colour-on-dark.svg`, made from `horizontal-white.svg` by changing only fills (strokes `#FFF3DF`, triangle `#EB4A2C`, wordmark white). Polygon coordinates must stay byte-identical; a test asserts it.
- Your pages: Dashboard, Inbox (unread count), Waits, Receipts.
- Explore: Discover, Compare, Guided tour.
- **My sites**: a switcher showing the current site (favicon, name, health word), then that site's five pages indented under a thin line: Overview, Who's waiting, Callers, Actions & kit, Health. The switcher menu lists, in groups: "My sites", "Following · public view", and "Add your site". The split is today's rule (`useSites.ts`): a site this workspace has verified is in My sites; any other added site is in Following, with a "Verify you run it" link. No new flag on `sites`. A followed site shows the pages its public view supports, as today. The Dashboard's "My sites" count and Get started's "add a site" both mean verified sites. The shown site is the one in the URL, else the last one visited, else the first. With no sites: the switcher shows the read-only example (5.4).
- Footer: Help & docs, Settings (lucide-style cog).
- Hover is faint; only the current page looks selected.
- Below 1024 px the sidebar collapses to icons; on phones it becomes a bottom bar plus a "More" sheet (today's behaviour, restyled), with Esc and focus handling.

**Top bar (52 px):** breadcrumb only when the page is two levels deep (no title for single-level pages); Search or ask (Ctrl K / ⌘K, the existing command palette); Agent files menu; bell (opens Inbox, dot when unread); Ask agent (the existing drawer with Chat, Agent activity, AI model). The 4 Dec UI notes are fixed here: the agent card is readable, the drawer header uses the W3GENT mark, "New chat" sits in the drawer header, the site menu shows real favicons.

### 5.2 Pages

Each page follows the mockup. Notes on behaviour the mockup only implies:

- **Dashboard** (`/app`): needs-you callout (newest waiting alert), four counts that link to their pages, "Since your last visit" (newest first), Full activity record link, Get started checklist (hidden when all four are done or when dismissed). The empty version: "Start in one click" (wait for a sold-out part; guided tour; add a site you run), "See it from the shop's side" (5.4), "W3GENT never", and an empty "Since your last visit". Today's front-door redirect and WaitDoor are retired; their picks live in New wait.
- **Inbox**: tabs All, Needs you, Alerts, Receipts; Not now; Mark all as seen; Install app.
- **Waits**: list (running, paused, done) and **New wait**: one "Product or site" address field that detects what it is (a W3GENT-declared feed, a WooCommerce product, or neither, with the reason); "Try" chips for the real example items; the sentence builder "Alert me when [item] is [condition]" with a "Now: …" line from the live draft; "Tell <site> too" (D3) where the source supports it; two-site waits (D4) as one of the Try chips and a mode of the builder; the "What happens next" timeline. **Wait detail** and **alert page** keep every field and action in the feature map.
- **Receipts**: list, filter by source, check one / check all against the provider, export, evidence.
- **Discover**: one search box (finds sites; a pasted address or package link offers to add or check it), category chips, sources filter, shuffle, the pairing banner (shown only while both example sites are publicly listed), card grid (favicon, category, source, description, capability tags, Trust card, Add/Added), show more, how ordering works, download `index.json`.
- **Compare**: with fewer than two of the person's sites, an empty state explains why and offers "Add VoltParts and Mendwell" (the normal add flow, each with its consent) and Discover. Otherwise: question first, sites as removable chips (from the person's sites, 2–4), answers side by side as written with the real time each took and its trace; optional per-site item picker for sites with declared feeds (section 7.2); "Can these two work together?" with the real pair check.
- **Guided tour** (`/app/trip` content): the six real steps with progress.
- **Site pages**: Overview, Who's waiting, Callers, Actions & kit (tabs Actions, Shares, Export kit), Health (failing section first). Owner-only controls are hidden in read-only views.
- **Settings**: Workspace, Notifications, AI model, Developer access, Activity record. **Help & docs**: same sections, grouped, with search; Replay the tutorial.

### 5.3 Routes

New canonical routes: `/app` (Dashboard), `/app/inbox`, `/app/waits`, `/app/waits/new`, `/app/waits/[id]`, `/app/waits/[id]/alert/[eid]`, `/app/receipts`, `/app/discover`, `/app/compare`, `/app/tour`, `/app/s/[siteId]` (+ `/waiting`, `/callers`, `/actions`, `/health`), `/app/settings`, `/app/docs`, `/app/add-site`.
Every old route redirects to its new home with hashes and query kept: `/app/wait`, `/app/wait/new`, `/app/wait/[id]`, `/app/watches`, `/app/watches/[id]`, `/app/watches/[id]/event/[eid]`, `/app/trip`, `/app/overview`, `/app/list`, `/app/capabilities`, `/app/activity`. Push notifications, receipts and callbacks already in the wild point at old URLs, so redirects are permanent.

### 5.4 First visit (a judge)

- A new browser gets an empty workspace (cookie, as today). Nothing is pre-seeded.
- The first screen is the empty Dashboard, rendered at once from the workspace state; no skeleton-then-redirect flash.
- "See it from the shop's side" and the empty My sites switcher open **VoltParts' real public dashboard**: VoltParts' verified owner turns on its public dashboard link (existing feature), and the app reads it through the existing public dashboard route. The token is a build setting (`NEXT_PUBLIC_EXAMPLE_DASHBOARD`). The view is labelled "Example · read-only" and hides every owner action. It shows only what `GET /public/dashboards/:token` returns today (name, origin, description, file checks, verified, listed, 7-day analytics without events): Overview (tiles, calls chart, callers; no "Since your last visit", no period switch) and Health (files, ownership, listing). Who's waiting shows the counts already in the analytics `waiting` part. Actions & kit is not shown for the example. The public route does not grow; site events stay the owner's. If the setting is missing or the dashboard is off, the example entry is not shown. **Owner action:** turn VoltParts' public dashboard on and give the token.
- The view switch in the mockup ("First visit / Your workspace") is a mockup tool only; it is not built.

## 6. Real data, element by element

Rule: if a value has no source below, it is not rendered. No fallbacks to sample values.

| Element | Source |
|---|---|
| Dashboard counts: waits running, needs you, receipts, my sites | `GET /watches` (active), `GET /inbox` (`waiting`), `GET /receipts`, `GET /sites` |
| Needs-you callout | `GET /inbox` → newest `waiting` alert |
| Since your last visit | `GET /inbox` `latest` + `site_events` of the person's verified sites (via each site's analytics `events`); "last visit" is the time this browser last opened the Dashboard (stored locally) |
| Get started | watch exists; a confirmed or unknown action attempt exists; tour finished (local flag set by the tour's last step); a site exists |
| Inbox, Receipts | `GET /inbox`, `GET /receipts`, `/receipts/check`, `/receipts/export` |
| Waits list, wait detail, alert | `GET /watches`, `/watches/:id`, events, action attempts (as today) |
| New wait detection and "Now: …" | `/watches/draft`, `/watches/shop/draft`, `/watches/external/draft`, `/public/watchable` |
| Site switcher health word | site row's `files_check` and verification |
| Overview tiles, chart, callers, waiting, since your last visit | `GET /sites/:id/analytics` (`waiting`, `calls.byDay`, `alerts`, `events`) |
| Who's waiting | `/sites/:id/demand` |
| Health | file check, verification, listing, tests, conformance (as today) |
| Discover cards | `GET /index` plus section 7.1 |
| Compare answers and times | in-browser run as today (`answer`, `ms`, trace) |
| Compare Price/When rows, Together line | section 7.2 only |
| Settings workspace id, created, counts | `GET /workspace/state` |
| Example owner view | public dashboard route (5.4) |

## 7. Data additions

### 7.1 Discover: capability tags and categories
- When W3GENT checks a listed site (listing and the daily recheck), it stores a short capability summary from the site's own declared capabilities (the same files the listing check already reads): up to six tags, each the declared action or read `name` turned into words (`reserve_part` → "Reserve part"; a read with a `watch` block gets "Live" in front, for example "Live stock"). Descriptions are never used; nothing is invented.
- When an owner lists a site, they pick one category from a fixed list: Shopping, Repair & services, Travel, Health, Finance, Legal, Security, Developer tools, Other. Stored with the listing; changeable by the owner.
- Directory-only and NANDA-only entries show no tags and no category. Category chips filter only entries that have one; an "Uncategorised" count is shown honestly.
- `index.json` gains `category` and `capabilities` for listed entries (additive; Docs updated). The signed `index.agents.json` is unchanged: it lists agent packages, not these fields.
- Owners set or change the category in Health → Listing. **Owner action at deploy:** set the categories for VoltParts and Mendwell, so Discover's chips filter real entries on day one.

### 7.2 Compare: structured rows only from declared feeds
- For a selected site whose declaration has a watchable read, the person may pick an item from that feed (the same picker as New wait). The row shows that item's live value and time from the feed, labelled with the feed's source time.
- "Price" and "When" rows appear only for picked feed items. The free-text answer stays the primary content.
- The "Together" line appears only when two picked items both have a numeric price (summed in the feeds' shared currency) and one has a time; it links to the two-site plan (D4). Otherwise it is not shown.

## 8. Beyond the mockup (finish)

- Skeletons shaped like the final content, held until data arrives; no layout shift (reserve space for counts and charts).
- Every page has a designed empty, loading, error ("couldn't reach…", with retry) and offline state.
- Optimistic updates where safe (Not now, Mark all seen, pause/resume), rolled back with a toast on failure.
- Subtle motion: 150–200 ms transitions on menus, drawer and sheets; respects reduced motion.
- Keyboard: every control reachable; Esc closes menus, sheets and the palette; focus returns to the trigger; arrow keys in tabs and menus (fixes M12).
- Accessibility: WCAG 2.1 AA contrast, labelled icons, `aria-current` in nav, live regions for alerts.
- Responsive down to 375 px, checked on each page.
- Times shown relative ("6 min ago") with the exact time on hover; numbers tabular.
- Favicons: the site's real favicon via the existing icon route, with the coloured-letter fallback.

## 9. Proof

- Unit and e2e tests carry over and are updated for new routes; new tests for: redirects (every old route), the brand SVG coordinates, the empty Dashboard, the example view hiding owner actions, Discover tags/category, Compare rows appearing only with feed items, no sample values (a test that fails if known mockup literals such as "₹5,800" or "VP-FAB3CBCB" appear in `web/src`).
- Evidence in `docs/evidence/plan-refine/`: screenshots of every page in both states (first visit, owner workspace) at 1440 and 375 px, with the live URLs.
- `TRACK_H_STATUS.md` and `PRIORITIES.md` updated; the 4 Dec UI notes and the O1 minors this touches (fixed-order Health, Watches "Loading…", "None yet" while loading, Settings hash selector, More sheet focus, SiteSwitcher `Row`) are closed with evidence.

## 10. Left to the builder

- Component breakdown, file names, and how the design system is expressed in Tailwind 4 tokens.
- The exact capability-tag shortening rule, within 7.1's "never invented".
- Plan order after the shell, as long as each task leaves the app working.
