// The receiver's public address on Vercel. Cloudflare doesn't let one Worker fetch another Worker
// of the same account over workers.dev, and W3GENT runs on Cloudflare too, so W3GENT posts here and
// this passes the signed request through untouched; the receiver checks the signature.
export const config = { runtime: "edge" };
const PASS = ["content-type", "webhook-id", "webhook-timestamp", "webhook-signature", "x-mcp-subscription-id"];

export default async function handler(request) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const headers = {};
  for (const h of PASS) if (request.headers.get(h) !== null) headers[h] = request.headers.get(h);
  const r = await fetch(process.env.RECEIVER_URL, { method: "POST", headers, body: await request.text(), redirect: "manual" });
  return new Response(r.status === 204 ? null : await r.text(), { status: r.status, headers: { "content-type": r.headers.get("content-type") || "text/plain" } });
}
