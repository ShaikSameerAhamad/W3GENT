# W3GENT Events: evidence (9 Dec 2026, local only)

Run from the repository root: `node docs/evidence/plan-events/local-evidence.mjs`. It starts the fixture sites and a local Worker (`wrangler dev`, empty local D1, test-only keys), lists the fixture shop, and acts as an outside MCP client against the Worker's `/public/agent/mcp`. A local Standard Webhooks receiver on 127.0.0.1:8899 checks every signature.

Output of the run on 9 Dec 2026:

```
events/list                  ["w3gent.127.0.0.1.get_stock"]
poll (no sign-in)            {"status":200,"events":0,"nextPollMs":60000}
subscribe without sign-in    {"status":401,"code":-32024,"www":"Bearer resource_metadata=\"https://w3gent.vercel.app/.well-known/oauth-protected-resource\", scope=\"events\""}
subscribe with API key       {"id":"sub_03790c75035e"}
poll with cursor             [{"kind":"item.changed","item":"BAT-1","fields":{"stock":5},"previous":{"stock":0}}]
webhook receiver got         [{"type":"verification","signatureOk":true},{"type":"event","signatureOk":true,"kind":"item.changed","item":"BAT-1","fields":{"stock":5}}]
D1 rows                      {"feeds":1,"items":3,"events":1,"deliveries":1,"subs":1}
RESULT                       PASS
```

What it shows:
- A poll needs no sign-in; a webhook needs one, and the 401 tells an MCP client where to sign in.
- The first fetch is a baseline (no events). One stock change gives one log row, one poll event and one signed webhook.
- D1 writes for that change: 1 feed_events row, 1 webhook_deliveries row, 3 event_items rows from the baseline (one per item), plus the feed's own due/seq updates. A poll writes nothing.

Also verified: `npm test` (root 17, worker 556+, web 395+) and `e2e/events.spec.ts` (4/4: metadata, Allow → code → token, Deny → access_denied, unknown app refused, key shown once, app disconnected).

Not yet verified: production (not deployed), and a real client (ChatGPT) connecting with OAuth. Both wait for the owner's OK to deploy.
