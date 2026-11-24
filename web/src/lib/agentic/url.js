// Parses what a developer pastes: a site address (https://site.example) or an exact network URL
// (https://site.example/network_name). A trailing slash keeps the whole path as the site
// (https://user.github.io/site/). HTTPS only, except loopback addresses for local work.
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
  // A pasted manifest address means its site: the manifest sits at the site base.
  if (last === "agent-manifest.json") {
    const rest = segments.slice(0, -1);
    return { ok: true, origin: u.origin, base: u.origin + (rest.length ? "/" + rest.join("/") : ""), networkName: null, networkUrl: null };
  }
  if (/\.(network\.json|hocon|json)$/i.test(last)) return { ok: false, reason: "invalid_url", detail: "Paste the site address or its network URL." };
  if (!segments.length) return { ok: true, origin: u.origin, base: u.origin, networkName: null, networkUrl: null };
  // A trailing slash means the whole path is the site (e.g. https://user.github.io/site/), as in the runtime.
  if (u.pathname.endsWith("/")) return { ok: true, origin: u.origin, base: u.origin + "/" + segments.join("/"), networkName: null, networkUrl: null };
  const base = u.origin + (segments.length > 1 ? "/" + segments.slice(0, -1).join("/") : "");
  return { ok: true, origin: u.origin, base, networkName: last, networkUrl: base + "/" + last };
}
