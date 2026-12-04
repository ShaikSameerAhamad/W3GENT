// The server's files check for a public listing: the site's manifest and network file are public,
// allow other sites to read them (CORS), and are structurally sound. It reads them through the
// safe fetch (no private addresses, no redirects) the way another site's browser would: with
// W3GENT's origin and no cookies. It does not run the site's agents; live tests stay in browsers.
import { safeFetchText } from "./safe-fetch.js";

export const CHECK_IDS = ["https", "manifest_found", "manifest_cors", "manifest_valid", "network_found", "network_cors", "network_valid", "front_agent", "two_agents"];
const ORIGIN = "https://w3gent.vercel.app";
const MAX_BYTES = 524288;
const REASONS = { redirects: "it redirects", not_found: "not found (404)", unsafe_url: "not a public HTTPS address", timeout: "took too long", too_large: "larger than 512 KB", http_error: "answered with an error", unreachable: "couldn't be reached" };

const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const corsOk = (headers) => {
  const v = headers?.get?.("access-control-allow-origin");
  return v === "*" || v === ORIGIN;
};

export async function checkSiteFiles(base, networkName, { fetchImpl = fetch, allowLoopback = false, mayFetch } = {}) {
  const checks = [];
  let failed = false;
  const mark = (id, ok, detail) => {
    checks.push({ id, status: ok ? "passed" : "failed", detail });
    if (!ok) failed = true;
    return ok;
  };
  const texts = {};
  const finish = async (extra = {}) => {
    for (const id of CHECK_IDS.slice(checks.length)) checks.push({ id, status: "failed", detail: "not checked" });
    // The files' fingerprints (the same SHA-256 of the text a browser computes), when both were read.
    const hashes = texts.manifest !== undefined && texts.network !== undefined ? { manifestHash: await sha256(texts.manifest), networkHash: await sha256(texts.network) } : {};
    return { ok: !failed && checks.every((c) => c.status === "passed"), checks, networkUrl: base + "/" + networkName, networkName, ...hashes, ...(subrequestLimit ? { subrequestLimit: true } : {}), ...extra };
  };
  let subrequestLimit = false;
  const get = async (url) => {
    const r = await safeFetchText(url, { fetchImpl, allowLoopback, maxBytes: MAX_BYTES, headers: { origin: ORIGIN, accept: "application/json" } });
    if (r.reason === "subrequest_limit") subrequestLimit = true;
    return r;
  };

  let u;
  try {
    u = new URL(base);
  } catch {
    mark("https", false, "not a valid address");
    return finish();
  }
  const loopback = allowLoopback && u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  if (!mark("https", u.protocol === "https:" || loopback, u.protocol === "https:" ? "served over HTTPS" : "not served over HTTPS")) return finish();

  const m = await get(base + "/agent-manifest.json");
  if (m.ok) texts.manifest = m.text;
  if (!mark("manifest_found", m.ok, m.ok ? "agent-manifest.json is public" : `agent-manifest.json ${REASONS[m.reason] || m.reason}`)) return finish();
  if (!mark("manifest_cors", corsOk(m.headers), corsOk(m.headers) ? "other sites may read it" : "no CORS header allowing other sites to read it")) return finish();
  let manifest;
  try {
    manifest = JSON.parse(m.text);
  } catch {
    mark("manifest_valid", false, "agent-manifest.json is not valid JSON");
    return finish();
  }
  // With no network named, the manifest's first one is checked.
  const first = manifest?.networks?.[0]?.name;
  if (!networkName && typeof first === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(first)) networkName = first;
  const entry = Array.isArray(manifest?.networks) ? manifest.networks.find((n) => n && n.name === networkName) : null;
  const entryOk = entry && typeof entry.front_man === "string" && typeof entry.hocon === "string" && entry.hocon;
  if (!mark("manifest_valid", Boolean(entryOk), entryOk ? `lists network ${networkName}` : `lists no network named ${networkName} with a front agent and a file`)) return finish({ manifest });

  let fileUrl;
  try {
    fileUrl = new URL(entry.hocon, base + "/").href;
  } catch {
    mark("network_found", false, "its network file address is invalid");
    return finish({ manifest });
  }
  // The caller may hold back a read of another server; then there is no result at all.
  if (mayFetch && !(await mayFetch(fileUrl))) return finish({ held: true });
  const n = await get(fileUrl);
  if (n.ok) texts.network = n.text;
  if (!mark("network_found", n.ok, n.ok ? "the network file is public" : `the network file ${REASONS[n.reason] || n.reason}`)) return finish({ manifest });
  if (!mark("network_cors", corsOk(n.headers), corsOk(n.headers) ? "other sites may read it" : "no CORS header allowing other sites to read it")) return finish({ manifest });
  if (!/\.json$/i.test(new URL(fileUrl).pathname)) {
    mark("network_valid", false, "HOCON can't be checked on the server; publish the resolved JSON");
    return finish({ manifest });
  }
  let network;
  try {
    network = JSON.parse(n.text);
  } catch {
    mark("network_valid", false, "the network file is not valid JSON");
    return finish({ manifest });
  }
  const tools = Array.isArray(network?.tools) ? network.tools.filter((t) => t && typeof t.name === "string") : null;
  if (!mark("network_valid", Boolean(tools), tools ? "the network file is valid JSON with agents" : "the network file lists no agents")) return finish({ manifest });
  if (!mark("front_agent", tools.some((t) => t.name === entry.front_man), `front agent ${entry.front_man} ${tools.some((t) => t.name === entry.front_man) ? "is defined" : "is not defined"}`)) return finish({ manifest });
  mark("two_agents", tools.length >= 2, `${tools.length} agent${tools.length === 1 ? "" : "s"}`);
  return finish({ manifest });
}
