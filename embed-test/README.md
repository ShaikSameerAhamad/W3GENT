# W3GENT embed test page

A small static page on its own Vercel project (its own origin, `https://w3gent-embed-test.vercel.app`), apart from W3GENT. It embeds a W3GENT share with the public snippet (`https://w3gent.vercel.app/embed.js`) to prove that embeds work on a third-party page (design §7.7, H-10/HA-08).

Open it with `?token=<share token>`. VoltParts' and Mendwell's declarations list this origin for their writes, so a reservation or booking can be tried from here; reads are allowed on any site.

Deploy: `npx vercel deploy --prod` in this folder (project `w3gent-embed-test`). It holds no secrets and stores nothing.

