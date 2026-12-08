# Runtime fixes for the official agentic-web runtime

Small, checked edits to the browser runtime from `cognizant-ai-labs/agentic-web` (`skills/agentify-website/runtime`), for any site built on it. Apache-2.0, no dependencies, Node 22.

## What each fix solves

- **No repeated write.** If the model asks for the same write twice in one chat (same action, same arguments), it isn't done again, and the model is told the first reference. A write whose outcome is unknown isn't retried either. "New chat" forgets them.
- **A Decline stays declined.** After the visitor presses Decline, the same site isn't asked again in that turn. The model is told the truth: it is not a timeout or an error.
- **Loose UI from small models is repaired.** When a model writes a form or a choice in a common but different shape (`type` for `kind`, a `fields` list, `label` for `title`), it is translated so the visitor gets the form, not plain text.
- **"Tomorrow" becomes a date.** Date arguments such as "today", "tomorrow", "friday" or "kal" become `YYYY-MM-DD` before a site is called, and tools that take a date are told today's date. The time zone is a setting.
- **A partner's write is confirmed on the caller's page.** When another site's agent asks for a write on your site, your visitor confirms it on your page first. Today such writes run without being shown, which the spec does not allow.

## Use

```
node apply.mjs <path to your copy of skills/agentify-website/runtime> [--utc-offset 330]
```

- `--utc-offset` is minutes east of UTC (330 is India). Without it, dates use the visitor's own clock.
- It adds `fix-when.js`, `fix-shape.js` and `runtime-fixes.json` to the folder and edits `actions.js`, `cruse.js`, `engine.js` and `runner.js`.
- If any edit doesn't match exactly once, or an edited file wouldn't parse, it stops and changes nothing.
- A second run on the same folder says "Already applied" and changes nothing.
- From code: `import { applyFixes } from "./apply.mjs"; applyFixes(dir, { utcOffsetMinutes: 330 })`.

## Supported runtime

Commit `d6d15911048b46b74f7e5a212ebc55b3daf97951` of `cognizant-ai-labs/agentic-web`, which is the runtime W3GENT builds with every day. On later commits the script refuses rather than guess (checked against `main` at 7fe6586, 8 Dec 2026: refused, nothing changed).

## Undo

Restore the runtime folder from your copy of the official repository, for example `git checkout -- skills/agentify-website/runtime` and delete the three added files.

## Tests

`node --test "community/runtime-fixes/*.test.mjs"` from the W3GENT repository root. They need a copy of the pinned runtime; with `CI=1` they fetch it.
