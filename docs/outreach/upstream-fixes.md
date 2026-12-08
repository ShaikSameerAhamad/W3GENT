# Upstream pull request drafts (not sent)

For `cognizant-ai-labs/agentic-web`. The owner decides what to send. Checked against `main` at 7fe6586 on 8 Dec 2026: both problems are still there.

## 1. A provider error reaches the visitor as raw JSON (issue #130, open)

**Problem.** When a provider answers with an error (for example a free key's daily limit, HTTP 429), `runtime/llm.js:141` throws `LLM HTTP <status>: <first 300 characters of the body>`, and `ui.js` shows that in the chat. The visitor sees JSON cut mid-word and nothing they can act on.

**What the runtime already has.** `provider-error.js` turns a *failed connection* (CORS, a local router not running) into a clear sentence. It doesn't handle an HTTP error that did arrive.

**Change (small).** In `llm.js`, for a non-OK response, read `error.message` from a JSON body when there is one, and throw a `ProviderError` with one line by status, keeping the original text as `cause`:
- 401/403: "The AI provider refused the key. Check it in AI model settings."
- 429: "The AI provider's limit is reached. Wait a little or choose another provider in AI model settings."
- 5xx: "The AI provider had a problem. Try again in a moment."
- anything else: "The AI provider answered with an error (HTTP <status>)."

Add the provider's own message after it, cut at a word boundary, at most 160 characters. Test: a stub router answering 429 with Google's JSON body; the chat shows the 429 line, and no `{`.

## 2. A site's own `write` action runs without showing the visitor

**Problem.** In `runtime/runner.js` (line 392 on main, 375 at d6d1591), the page confirms its own actions only when they are `irreversible`. An action with `effect: "write"` runs without being shown. The skill's `SKILL.md` lists this as a limit: the spec doesn't allow it, and a model that follows text in a partner's answer could change the page's state without asking. A partner's write is not affected: it already runs in the partner's own window, where the visitor confirms it (`references/linking.md`).

**Spec line.** A write needs the visitor's consent on the page where it happens.

**Change (one line).**

```js
const confirm = registered.effect !== "read" && ctx.isTop
  ? ctx.confirmWebsiteActions : async () => true;
```

Test: a top-level `write` asks `confirmWebsiteActions` once, and Decline runs nothing; a `read` asks nothing; a partner's write still asks nothing on the calling page. The edit and its test are in `community/runtime-fixes/`.

## Not drafted

The other fixes (no repeated write, Decline told truthfully, loose UI shapes, dates) help small free models but change behaviour that maintainers may want differently. Offer them as a link to `community/runtime-fixes` instead, if the owner agrees.
