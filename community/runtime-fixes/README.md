# Runtime fixes for the official agentic-web runtime

Small, checked edits to the browser runtime from `cognizant-ai-labs/agentic-web` (`skills/agentify-website/runtime`), for any site built on it. Apache-2.0, no dependencies, Node 22.

## What each fix solves

- **No repeated write.** If the model asks for the same write twice in one chat (same action, same arguments), it isn't done again, and the model is told the first reference. A write whose outcome is unknown isn't retried either. "New chat" forgets them. Only writes whose result carries a `reference` are remembered, and a deliberate second identical write needs a new chat.
- **A Decline stays declined.** After the visitor presses Decline, the same site isn't asked again in that turn. The model is told the truth: it is not a timeout or an error.
- **Loose UI from small models is repaired.** When a model writes a form or a choice in a common but different shape (`type` for `kind`, a `fields` list, `label` for `title`), it is translated so the visitor gets the form, not plain text.
- **"Tomorrow" becomes a date.** Date arguments such as "today", "tomorrow", "friday" or "kal" become `YYYY-MM-DD` before a site is called, and tools that take a date are told today's date. The time zone is a setting.
- **Your own writes are shown first.** An action of your site with `effect: "write"` is shown to the visitor on your page before it runs, as `irreversible` ones already are. Today it runs without being shown, which the skill lists as a limit. A partner's write is unchanged: the partner's own window confirms it.
- **"Connect with Otari" works again.** Otari moved its sign-in to one address per region without a redirect, so the button in a runtime from before 20 Dec 2026 ends on an error page. It now has a US and an EU button, each using its own region.

## Use

```
node apply.mjs <path to your copy of skills/agentify-website/runtime> [--utc-offset 330]
```

- `--utc-offset` is minutes east of UTC (330 is India). Without it, dates use the visitor's own clock.
- It adds `fix-when.js`, `fix-shape.js` and `runtime-fixes.json` to the folder and edits `actions.js`, `cruse.js`, `engine.js`, `otari-connect.js`, `runner.js` and `ui.js`.
- If any edit doesn't match exactly once, or an edited file wouldn't parse, it stops and changes nothing.
- A second run on the same folder says "Already applied" and changes nothing.
- From code: `import { applyFixes } from "./apply.mjs"; applyFixes(dir, { utcOffsetMinutes: 330 })`.

## Supported runtime

Commit `295c757a81b70408c2fc8dce4f69ebde1fa45461` of `cognizant-ai-labs/agentic-web`, (16 Dec 2026), which is the runtime W3GENT builds with every day. On any other commit the script refuses rather than guess. Until 17 Dec these fixes targeted d6d1591.

## Undo

Restore the runtime folder from your copy of the official repository, for example `git checkout -- skills/agentify-website/runtime` and delete the three added files.

## Tests

`node --test "community/runtime-fixes/*.test.mjs"` from the W3GENT repository root. They need a copy of the pinned runtime; with `CI=1` they fetch it.
