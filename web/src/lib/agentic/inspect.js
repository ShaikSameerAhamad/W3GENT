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

// Fetches a public file with no credentials; returns { text } or a failure object.
async function getText(url, expectedOrigin, { fetchImpl, timeoutMs, maxBytes }, invalidReason) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    // Redirects are never followed: following one would contact a place the user didn't approve.
    const res = await fetchImpl(url, { credentials: "omit", cache: "no-store", redirect: "manual", signal: abort.signal });
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) return fail("policy_refused", "it redirects to another address; paste the address it redirects to");
    const finalOrigin = res.url ? new URL(res.url).origin : expectedOrigin;
    if (finalOrigin !== expectedOrigin) return fail("policy_refused", `redirected to ${finalOrigin}, which you didn't approve`);
    if (res.status === 404) return fail(invalidReason === "manifest_invalid" ? "manifest_not_found" : "network_not_found", `${url} returned 404`);
    if (!res.ok) return fail(invalidReason, `${url} returned ${res.status}`);
    if (Number(res.headers?.get?.("content-length") || 0) > maxBytes) return fail(invalidReason, "file too large");
    const text = await res.text();
    if (enc.encode(text).length > maxBytes) return fail(invalidReason, "file too large");
    return { text };
  } catch (e) {
    if (abort.signal.aborted) return fail("timeout", `${url} took longer than ${Math.round(timeoutMs / 1000)} s`);
    return fail("blocked_by_cors", "The browser couldn't read " + url);
  } finally {
    clearTimeout(timer);
  }
}

export async function inspectSite({ base, networkName }, { fetchImpl = fetch, runtime, timeoutMs = 15000, maxBytes = 524288 } = {}) {
  const origin = new URL(base).origin;
  const opts = { fetchImpl, timeoutMs, maxBytes };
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
  if (new URL(fileUrl).origin !== origin) return fail("policy_refused", `its network file is on ${new URL(fileUrl).origin}, which you didn't approve`);
  const n = await getText(fileUrl, origin, opts, "network_invalid");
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
  return {
    ok: true,
    base,
    networkName: name,
    networkUrl: base + "/" + name,
    networks: names,
    manifestHash: await sha256Hex(m.text),
    networkHash: await sha256Hex(n.text),
    snapshot: buildSnapshot(manifest, config, name),
  };
}
