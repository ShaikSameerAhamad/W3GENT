// Cloudflare Access for the ops console: every request carries Access's signed token in
// Cf-Access-Jwt-Assertion. The Worker checks it itself (RS256 with the team's published keys, the
// application's audience, the team as issuer, not expired) and refuses anything else.
const CERTS_TTL_MS = 3600000;
const certCache = new Map(); // teamDomain → { at, keys }

const b64uBytes = (s) => {
  const t = String(s).replaceAll("-", "+").replaceAll("_", "/");
  const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const b64uJson = (s) => JSON.parse(new TextDecoder().decode(b64uBytes(s)));

async function keysFor(teamDomain, fetchImpl, nowMs) {
  const hit = certCache.get(teamDomain);
  if (hit && nowMs - hit.at < CERTS_TTL_MS) return hit.keys;
  const r = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error("certs unavailable");
  const keys = (await r.json())?.keys;
  if (!Array.isArray(keys)) throw new Error("certs invalid");
  certCache.set(teamDomain, { at: nowMs, keys });
  return keys;
}

export const resetAccessCache = () => certCache.clear();

export async function verifyAccessJwt(token, { teamDomain, aud, nowMs = Date.now(), fetchImpl = (...a) => fetch(...a) }) {
  if (typeof token !== "string" || token.length > 8192) return { ok: false, reason: "access_required" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "access_required" };
  try {
    const header = b64uJson(parts[0]);
    const payload = b64uJson(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return { ok: false, reason: "access_required" };
    const jwk = (await keysFor(teamDomain, fetchImpl, nowMs)).find((k) => k.kid === header.kid && k.kty === "RSA");
    if (!jwk) return { ok: false, reason: "access_required" };
    const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const signed = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64uBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
    if (!signed) return { ok: false, reason: "access_required" };
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    const now = Math.floor(nowMs / 1000);
    if (!auds.includes(aud) || payload.iss !== `https://${teamDomain}` || !(Number(payload.exp) > now) || (payload.nbf !== undefined && Number(payload.nbf) > now + 60)) return { ok: false, reason: "access_required" };
    return { ok: true, email: typeof payload.email === "string" ? payload.email.slice(0, 200) : "unknown" };
  } catch {
    return { ok: false, reason: "access_required" };
  }
}
