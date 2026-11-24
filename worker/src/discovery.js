// Discovery sources the Worker reads on the browser's behalf. Only these two fixed URLs are ever
// fetched: Cognizant's official list of agentic websites, and NANDA Index's public search
// (which sends no CORS header, so a browser can't call it directly).
import { json, err } from "./http.js";

export const DIRECTORY_URL = "https://raw.githubusercontent.com/cognizant-ai-labs/agentic-web/main/docs/agentic_websites.md";
export const NANDA_SEARCH_URL = "https://api.nandaindex.org/api/v1/search";
const TIMEOUT_MS = 8000;
const CACHE_SECONDS = 3600;
const HOSTNAME = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function parseDirectory(markdown) {
  const lines = String(markdown).split(/\r?\n/);
  const start = lines.findIndex((l) => /^\|\s*URL\s*\|\s*Name\s*\|/i.test(l));
  if (start < 0) return [];
  const entries = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.trim().startsWith("|")) break;
    const [url, name, description = "", team = "", agent = ""] = cells(line);
    if (!/^https:\/\//.test(url) || !name) continue;
    const link = agent.match(/\]\((https:\/\/[^)\s]+)\)/);
    entries.push({ name, url, description, team: team === "-" ? "" : team.replace(/`/g, ""), agentUrl: link ? link[1] : null });
  }
  return entries;
}

export function domainFromIdentifier(urn) {
  const m = String(urn || "").match(/^urn:air:([^:]+):/);
  return m && HOSTNAME.test(m[1]) ? m[1].toLowerCase() : null;
}

// Fetches a fixed upstream URL with a timeout, through the Workers cache when it exists.
async function cachedFetch(url) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const hit = await cache.match(url);
    if (hit) return hit;
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "w3gent-api" } });
  if (!response.ok) throw new Error("upstream " + response.status);
  if (cache) {
    const copy = new Response(response.clone().body, { headers: { "content-type": response.headers.get("content-type") || "text/plain", "cache-control": `max-age=${CACHE_SECONDS}` } });
    await cache.put(url, copy);
  }
  return response;
}

export async function directoryRoute() {
  try {
    const text = await (await cachedFetch(DIRECTORY_URL)).text();
    return json({ ok: true, fetchedAt: new Date().toISOString(), entries: parseDirectory(text) });
  } catch {
    return err("directory_unavailable", 503);
  }
}

export async function nandaSearchRoute(request) {
  const q = (new URL(request.url).searchParams.get("q") || "").trim();
  if (q.length < 2 || q.length > 80) return err("invalid_query", 400);
  try {
    const data = await (await cachedFetch(NANDA_SEARCH_URL + "?q=" + encodeURIComponent(q))).json();
    const results = (Array.isArray(data?.results) ? data.results : []).slice(0, 20).map((r) => ({
      orgId: String(r.org_id ?? ""),
      name: String(r.display_name ?? r.org_id ?? ""),
      domain: domainFromIdentifier(r.identifier),
      identifier: String(r.identifier ?? ""),
      domainVerified: r.domain_verified === true,
    }));
    return json({ ok: true, results });
  } catch {
    return err("nanda_unavailable", 503);
  }
}
