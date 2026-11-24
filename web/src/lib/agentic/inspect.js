// Reads another agentic site's manifest and network in the visitor's browser (after consent),
// validates them with the vendored runtime's own parser and kernel, and reports one distinct
// reason for each kind of failure. Every dependency is a parameter so tests run it unchanged.
import { buildSnapshot } from "./snapshot.js";

const enc = new TextEncoder();

export async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function loadRuntimeModules() {
  const [hocon, kernel] = await Promise.all([
    import(/* webpackIgnore: true */ "/runtime/hocon.js"),
    import(/* webpackIgnore: true */ "/runtime/kernel.js"),
  ]);
  return { parseHocon: hocon.parseHocon, AgentNetwork: kernel.AgentNetwork, validateNetwork: kernel.validateNetwork };
}

const fail = (reason, detail, extra = {}) => ({ ok: false, reason, detail, ...extra });
const MAX_DEPTH = 64;

// Reads a body up to maxBytes and stops there, so a huge file is never downloaded in full.
async function readCapped(res, maxBytes) {
  if (!res.body?.getReader) {
    const text = await res.text();
    return enc.encode(text).length > maxBytes ? null : text;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) return null;
      chunks.push(value);
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  return new TextDecoder().decode(bytes);
}

// Bracket depth outside strings, checked before any parser recurses into the file.
export function nestingDepth(text) {
  let depth = 0;
  let max = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{" || c === "[") max = Math.max(max, ++depth);
    else if (c === "}" || c === "]") depth--;
  }
  return max;
}

// Fetches a public file with no credentials; returns { text, url } or a failure object.
// A redirect is never followed silently: the browser hides where it leads until it is followed,
// so the user is asked first (spec 0.3 §5: a redirect is a new destination under consent).
async function getText(url, expectedOrigin, { fetchImpl, timeoutMs, maxBytes, ask }, invalidReason) {
  const abort = new AbortController();
  let timer = setTimeout(() => abort.abort(), timeoutMs);
  const init = { credentials: "omit", cache: "no-store", signal: abort.signal };
  try {
    let res = await fetchImpl(url, { ...init, redirect: "manual" });
    let followed = false;
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
      if (!ask) return fail("policy_refused", "it redirects to another address; paste the address it redirects to");
      clearTimeout(timer);
      const allowed = await ask(expectedOrigin, "follow a redirect. The browser only shows where a redirect leads after following it, so this may contact another site", { redirectFrom: url });
      if (!allowed) return fail("consent_denied", `${url} redirects, and you chose not to follow it`);
      timer = setTimeout(() => abort.abort(), timeoutMs);
      res = await fetchImpl(url, { ...init, redirect: "follow" });
      followed = true;
    }
    const finalUrl = res.url || url;
    if (!followed && new URL(finalUrl).origin !== expectedOrigin) return fail("policy_refused", `redirected to ${new URL(finalUrl).origin}, which you didn't approve`);
    if (res.status === 404) return fail(invalidReason === "manifest_invalid" ? "manifest_not_found" : "network_not_found", `${url} returned 404`);
    if (!res.ok) return fail(invalidReason, `${url} returned ${res.status}`);
    if (Number(res.headers?.get?.("content-length") || 0) > maxBytes) return fail(invalidReason, "file too large");
    const text = await readCapped(res, maxBytes);
    if (text === null) return fail(invalidReason, "file too large");
    if (nestingDepth(text) > MAX_DEPTH) return fail(invalidReason, `nested too deeply (more than ${MAX_DEPTH} levels)`);
    return { text, url: finalUrl };
  } catch (e) {
    if (abort.signal.aborted) return fail("timeout", `${url} took longer than ${Math.round(timeoutMs / 1000)} s`);
    return fail("blocked_by_cors", "The browser couldn't read " + url);
  } finally {
    clearTimeout(timer);
  }
}

// `ask(origin, purpose, extra?)` is the consent card; without it, other origins and redirects are refused.
export async function inspectSite({ base, networkName }, { fetchImpl = fetch, runtime, timeoutMs = 15000, maxBytes = 524288, ask } = {}) {
  const origin = new URL(base).origin;
  const opts = { fetchImpl, timeoutMs, maxBytes, ask };
  const m = await getText(base + "/agent-manifest.json", origin, opts, "manifest_invalid");
  if (!m.text && m.ok === false) return m;
  let manifest;
  try {
    manifest = JSON.parse(m.text);
  } catch {
    return fail("manifest_invalid", "agent-manifest.json is not valid JSON");
  }
  const networks = Array.isArray(manifest?.networks) ? manifest.networks.filter((n) => n && typeof n.name === "string") : null;
  if (!networks || !networks.length) return fail("manifest_invalid", "agent-manifest.json lists no networks");
  const names = networks.map((n) => n.name);
  let name = networkName;
  if (!name) {
    if (names.length > 1) return fail("network_choice", "This site publishes several networks.", { networks: names });
    name = names[0];
  }
  const entry = networks.find((n) => n.name === name);
  if (!entry) return fail("network_not_found", `This site has no network named ${name}.`, { networks: names });
  if (typeof entry.hocon !== "string" || !entry.hocon) return fail("manifest_invalid", `network ${name} has no hocon file`);
  const fileUrl = new URL(entry.hocon, base + "/").href;
  // Spec 0.3 §3.2 step 6: the network file may live on another origin; that origin needs its own consent.
  const fileOrigin = new URL(fileUrl).origin;
  if (fileOrigin !== origin) {
    if (!ask) return fail("policy_refused", `its network file is on ${fileOrigin}, which you didn't approve`);
    if (!(await ask(fileOrigin, `read the network file that ${origin}'s manifest points to`))) return fail("consent_denied", `its network file is on ${fileOrigin}, which you didn't allow`);
  }
  const n = await getText(fileUrl, fileOrigin, opts, "network_invalid");
  if (!n.text && n.ok === false) return n.reason === "network_not_found" ? fail("network_invalid", n.detail) : n;
  let config;
  try {
    config = /\.json$/i.test(new URL(fileUrl).pathname) ? JSON.parse(n.text) : runtime.parseHocon(n.text);
  } catch (e) {
    return fail("network_invalid", "The network file can't be parsed: " + String(e?.message || e).slice(0, 200));
  }
  let validation;
  try {
    validation = runtime.validateNetwork(new runtime.AgentNetwork(config, name));
  } catch (e) {
    return fail("network_invalid", String(e?.message || e).slice(0, 300));
  }
  if (validation.errors.length) return fail("network_invalid", String(validation.errors[0]).slice(0, 300));
  if (!(config.tools || []).some((t) => t?.name === entry.front_man)) return fail("network_invalid", `front agent ${entry.front_man} is not defined`);
  const files = { manifest: m.url, network: n.url };
  const origins = [...new Set([origin, new URL(m.url).origin, new URL(n.url).origin])];
  const snapshot = { ...buildSnapshot(manifest, config, name), sources: { files, origins }, agentCard: base === origin ? await readAgentCard(origin, opts) : null };
  return {
    ok: true,
    base,
    networkName: name,
    networkUrl: base + "/" + name,
    networks: names,
    files,
    origins,
    manifestHash: await sha256Hex(m.text),
    networkHash: await sha256Hex(n.text),
    snapshot,
  };
}

// An A2A Agent Card is the site's own claim about itself, read only when the site is the whole
// origin (a site under a path doesn't own its origin's .well-known). Optional: any failure is null,
// and a redirect is never followed (nobody is asked).
async function readAgentCard(origin, { fetchImpl }) {
  const got = await getText(origin + "/.well-known/agent-card.json", origin, { fetchImpl, timeoutMs: 5000, maxBytes: 65536 }, "agent_card");
  if (!got.text) return null;
  let card;
  try {
    card = JSON.parse(got.text);
  } catch {
    return null;
  }
  if (!card || typeof card !== "object" || Array.isArray(card)) return null;
  const str = (v) => (typeof v === "string" ? v.slice(0, 200) : "");
  const provider = card.provider && typeof card.provider === "object" ? card.provider : {};
  return { name: str(card.name), description: str(card.description), organization: str(provider.organization), url: str(card.url), version: str(card.version) };
}
