# W3GENT community pieces

Apache-2.0 (see `LICENSE`), separate from the rest of the repo so anyone can adopt them.

## Reuse declaration (`schemas/capabilities.v1.schema.json`)

A provider site says, in its own public file, which of its actions other sites may reuse as a share link or an embed, and where. No account and no central gatekeeper: edit the file and every reuse follows it.

Publish it at `https://<your origin>/.well-known/w3gent.json` with `Access-Control-Allow-Origin: *`. You can mirror it in your `agent-manifest.json` under a `w3gent` key; the `/.well-known` file is the one that counts.

```json
{
  "version": "w3gent.capabilities/v1",
  "provider": { "name": "VoltParts", "origin": "https://voltparts-agentic.vercel.app", "network_url": "https://voltparts-agentic.vercel.app/parts_supply" },
  "capabilities": [
    { "action_name": "get_part_availability", "effect": "read", "reuse": "read", "embed_origins": "*" },
    { "action_name": "reserve_part", "effect": "irreversible", "reuse": "write", "embed_origins": ["https://partner.example"] }
  ]
}
```

Full examples: `examples/voltparts.w3gent.json`, `examples/mendwell.w3gent.json`.

### How W3GENT applies it

- `action_name` is the name your bridge shares (`site-actions.js` / `bridge-actions.js`); `effect` must match the bridge's.
- `reuse`: `none`, `read` (show the result) or `write` (open your own window to confirm). `write` needs effect `write` or `irreversible`.
- `embed_origins`: the exact host pages (`https://host.example`, no path) that may frame the embed, or `"*"` for any site (reads only). Omitted means none: the share link still works full-page.
- An action you don't list isn't reusable once you publish a declaration.
- No declaration (404) means: your public reads may be reused anywhere; writes never.
- W3GENT re-reads the file every time an embed loads. If the file can't be read or doesn't validate, reuse is off until it can.
- `watch` (reads only) describes a public feed others may watch: `feed_url`, `item_key`, `safe_fields` with types, `min_poll_interval_seconds` (≥ 60) and an optional `followup_action`.

Your write window receives the calling site as its caller origin, and, for embeds, `requested_from`: the host page's origin as reported by W3GENT. Show it, and refuse if you want.

## Watchable feeds and conditions (`schemas/watch-condition.v1.schema.json`)

Put a `watch` block on a **read** action in your declaration to let people watch a public value, such as a part's stock, even when they've closed every tab:

```json
"watch": {
  "feed_url": "https://<your origin>/api/public/availability.json",
  "item_key": "sku",
  "safe_fields": [{ "name": "stock", "type": "integer" }],
  "min_poll_interval_seconds": 60,
  "followup_action": "reserve_part"
}
```

- The feed must be on your own origin, served as JSON with CORS `*`, at most 256 KB: an array of items, or `{ "items": [...], "revision": …, "updatedAt": "…" }`. Each item has the `item_key` field; an item's own `revision`/`updatedAt` win over the feed's.
- A condition is one comparison on one `integer` or `number` safe field: `{ "field": "stock", "op": "gt", "value": 0 }`, with `op` one of `gt`, `gte`, `equals`, `lte`, `lt`.
- W3GENT checks no more often than `min_poll_interval_seconds` (and at most once a minute), alerts once when the condition turns true after being false, and offers your `followup_action` in your own window. A match is never a reservation.
