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

## 2. A partner's `write` action runs without showing the visitor

**Problem.** In `runtime/runner.js:392`, the caller's page confirms only `irreversible` actions and only at the top level. When another site's agent asks for a `write` on this site, it runs without being shown. The skill's own `SKILL.md` lists it as a limit: the spec doesn't allow it, and a model that follows text in a partner's answer could change the page's state without asking.

**Spec line.** A write needs the visitor's consent on the page where it happens.

**Change (one line).**

```js
const confirm = (registered.effect === "irreversible" && ctx.isTop) || (!ctx.isTop && registered.effect !== "read")
  ? ctx.confirmWebsiteActions : async () => true;
```

Test: a nested call to a `write` action asks `confirmWebsiteActions` once; Decline runs nothing; a `read` asks nothing. The edit is in `community/runtime-fixes/edits.mjs`. W3GENT runs it limited to sites the visitor chose, because its own shops confirm in their own window.

## Not drafted

The other fixes (no repeated write, Decline told truthfully, loose UI shapes, dates) help small free models but change behaviour that maintainers may want differently. Offer them as a link to `community/runtime-fixes` instead, if the owner agrees.
