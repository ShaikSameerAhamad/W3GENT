import { test, expect } from "@playwright/test";

test("a prefetch-marked request still gets the embed's security headers", async ({ request }) => {
  const r = await request.get("/embed/" + "x".repeat(43), { headers: { "next-router-prefetch": "1", "x-w3g-embed": "forged" } });
  expect(r.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(r.headers()["x-robots-tag"]).toBe("noindex");
});
