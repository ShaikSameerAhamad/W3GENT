import { test, expect } from "@playwright/test";

test("a prefetch-marked request still gets the embed's security headers", async ({ request }) => {
  const r = await request.get("/embed/" + "x".repeat(43), { headers: { "next-router-prefetch": "1", "x-w3g-embed": "forged" } });
  // Whatever Next answers (it errors on this hand-made request), it can't be framed or run.
  expect(r.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(r.headers()["x-robots-tag"]).toBe("noindex");
});

test("the router's own prefetch still answers with page data", async ({ request }) => {
  const r = await request.get("/app/inbox", { headers: { rsc: "1", "next-router-prefetch": "1" } });
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("text/x-component");
});
