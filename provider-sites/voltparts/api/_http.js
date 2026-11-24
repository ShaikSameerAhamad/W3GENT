// Helpers for the same-origin API functions. Files starting with "_" are not endpoints on Vercel.
export const MAX_BODY_BYTES = 262144;

export function fail(res, status, reason) {
  return res.status(status).setHeader("cache-control", "no-store").json({ ok: false, reason });
}

export function sameOrigin(req) {
  return typeof req.headers.origin === "string" && req.headers.origin === "https://" + req.headers.host;
}

export function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || String(req.headers["x-real-ip"] || "");
}

export function backend() {
  const base = process.env.BACKEND_URL;
  const auth = process.env.BACKEND_AUTH;
  return base && auth ? { base, auth } : null;
}

export function bodyTooLarge(req) {
  if (Number(req.headers["content-length"] || 0) > MAX_BODY_BYTES) return true;
  return req.body !== undefined && Buffer.byteLength(JSON.stringify(req.body)) > MAX_BODY_BYTES;
}

export async function relay(res, response) {
  res.status(response.status);
  res.setHeader("content-type", response.headers.get("content-type") || "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  return res.send(await response.text());
}
