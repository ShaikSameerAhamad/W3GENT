# Event callbacks to the calling site (differentiator 3, design, 3 Dec 2026)

Approved by the owner on 3 Dec 2026.

## Intent
When a watch that another site started on W3GENT fires, that site hears about it and can follow up: Mendwell offers "your part is in, book the repair?". This is the looping, event-based agent behaviour of spec §7.

## Goals, non-goals, anti-goals
- Goals: signed events, only with the visitor's tick, only to the site that started the watch; Mendwell receives and acts.
- Non-goals: callbacks for watches made inside W3GENT; push notifications on the calling site; callbacks to a third site.
- Anti-goals: any personal data in an event; an endpoint a caller can point anywhere; a booking without Mendwell's own confirmation window.

## Approaches
1. **W3GENT makes a random reference** and returns it to the caller in the `start_watch` result (chosen): nothing the caller writes ends up in events.
2. The caller supplies its own reference: simpler to wire, but a site could put personal data in it.
3. No reference: the site only learns "someone's watch fired" and can't offer anything to the right visitor.

## Design
- A site declares `"events": { "endpoint": "https://<its own origin>/…" }` in its `/.well-known/w3gent.json`.
- The window shows "Also tell <host> when it happens" only when that is declared. Unticked by default.
- Ticked: W3GENT stores the endpoint and a random reference on the watch, and returns `callbackRef` to the caller.
- The every-minute run sends each fired alert once: id, reference, provider, action, item, condition, observed value, follow-up action, time. Signed Ed25519 over the RFC 8785 canonical body, with a key published at `https://w3gent.vercel.app/events.pub.pem`. Retried a few times; `410` stops it for good.
- The watch page shows "<host> is told when this fires" with a Stop button.
- Mendwell's server pins the public key, verifies, stores by reference and drops events older than 24 h. Its page keeps the reference in that browser and shows the offer on the next visit.

## Left to the builder
Header names, retry timing, table layout, the offer card's look.
