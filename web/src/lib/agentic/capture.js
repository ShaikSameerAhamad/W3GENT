// Reading which actions a site shares, in this browser after consent: its manifest names the
// bridge page, and the bridge's catalog lists the actions it shares with W3GENT's origin (only a
// browser can ask: the bridge talks over postMessage). W3GENT's server then reads the provider's
// own reuse declaration itself; the browser copy here is only to flag a manifest block that differs.
export const CAPTURE_PURPOSE = "read which actions it shares";

const baseOf = (networkUrl) => networkUrl.slice(0, networkUrl.lastIndexOf("/"));

async function getJson(fetchImpl, url) {
  try {
    const r = await fetchImpl(url, { credentials: "omit", cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

const canonical = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

export async function captureCapabilities(site, { ask, fetchImpl = (...a) => fetch(...a), Client }) {
  if (!(await ask(site.origin, CAPTURE_PURPOSE))) return { ok: false, reason: "consent_denied" };
  const manifestUrl = baseOf(site.networkUrl) + "/agent-manifest.json";
  const manifest = await getJson(fetchImpl, manifestUrl);
  if (!manifest || typeof manifest !== "object") return { ok: false, reason: "manifest_unavailable" };
  let bridgeUrl;
  try {
    bridgeUrl = typeof manifest.actions?.bridge === "string" ? new URL(manifest.actions.bridge, manifestUrl) : null;
  } catch {
    bridgeUrl = null;
  }
  if (!bridgeUrl || bridgeUrl.origin !== new URL(manifestUrl).origin) return { ok: false, reason: "no_bridge" };
  const providerName = String(manifest.brand || site.networkUrl.slice(site.networkUrl.lastIndexOf("/") + 1)).slice(0, 100);
  const client = new Client(bridgeUrl.href, providerName);
  let catalog;
  try {
    await client.connect(false);
    catalog = await client.request("catalog");
  } catch {
    return { ok: false, reason: "bridge_unavailable" };
  } finally {
    client.dispose();
  }
  if (!Array.isArray(catalog)) return { ok: false, reason: "bridge_unavailable" };
  const manifestDeclaration = manifest.w3gent && typeof manifest.w3gent === "object" ? manifest.w3gent : null;
  let declarationMismatch = false;
  if (manifestDeclaration) {
    const file = await getJson(fetchImpl, new URL(manifestUrl).origin + "/.well-known/w3gent.json");
    declarationMismatch = Boolean(file) && canonical(file) !== canonical(manifestDeclaration);
  }
  return {
    ok: true,
    bridgeUrl: bridgeUrl.href,
    providerName,
    catalog: catalog.slice(0, 100).map((c) => ({ name: c?.name, description: c?.description, effect: c?.effect, availability: c?.availability, inputSchema: c?.inputSchema })),
    manifestDeclaration,
    declarationMismatch,
  };
}

// What the provider's file said when W3GENT's server last read it, from the capabilities' bases.
export function declarationStatus(capabilities) {
  if (!capabilities?.length) return null;
  const bases = new Set(capabilities.map((c) => c.basis));
  if (bases.has("declaration_invalid")) return "invalid";
  if (bases.has("declaration_unavailable")) return "unavailable";
  if (bases.has("other_network")) return "other_network";
  if (bases.has("default")) return "none";
  return "declared";
}
