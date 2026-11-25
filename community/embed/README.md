# W3GENT embed snippet

Put a capability someone shared on W3GENT into your own page.

```html
<div data-w3gent-embed="SHARE_TOKEN" data-w3gent-title="VoltParts"></div>
<script src="https://w3gent.vercel.app/embed.js" async></script>
```

Or call `W3GENTEmbed.mount(element, "SHARE_TOKEN")` yourself.

- The capability runs in an isolated iframe on W3GENT's origin, with `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"`. Your page can't read it, and it can't read your page.
- It frames only on the pages the share and the provider both allow (`frame-ancestors`). Anywhere else the browser refuses it.
- Reads show the provider's live data. Writes open the provider's own window, where the visitor confirms; the provider keeps the receipt.
- Messages use the `w3gent.embed/v1` envelope: `ready`, then your page's `hello` with a nonce, then `resize` and `status` (a word such as `loaded`, `confirmed`, `cancelled`, `unknown`, `revoked`). The element receives `w3gent:status` events. No references, inputs or results ever reach your page.

A plain iframe works too, without the height and status messages:

```html
<iframe src="https://w3gent.vercel.app/embed/SHARE_TOKEN" title="VoltParts on W3GENT" referrerpolicy="origin"
  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
  style="width:100%;height:320px;border:0"></iframe>
```
