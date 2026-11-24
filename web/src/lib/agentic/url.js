// Parses what a developer pastes: a site address (https://site.example) or an exact network URL
// (https://site.example/network_name). HTTPS only, except loopback addresses for local work.
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function parseSiteInput(input) {
  let u;
  try {
    u = new URL(String(input || "").trim());
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  if (u.protocol === "http:" && !LOOPBACK.has(u.hostname)) return { ok: false, reason: "https_required" };
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, reason: "invalid_url" };
  if (u.search || u.hash || u.username || u.password) return { ok: false, reason: "invalid_url" };
  const segments = u.pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1] || "";
  if (/\.(network\.json|hocon|json)$/i.test(last)) return { ok: false, reason: "invalid_url", detail: "Paste the site address or its network URL." };
  if (!segments.length) return { ok: true, origin: u.origin, base: u.origin, networkName: null, networkUrl: null };
  const base = u.origin + (segments.length > 1 ? "/" + segments.slice(0, -1).join("/") : "");
  return { ok: true, origin: u.origin, base, networkName: last, networkUrl: base + "/" + last };
}
