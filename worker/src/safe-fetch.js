// The Worker's only way to read another site: one small public text file, over HTTPS, never to a
// private, loopback or link-local address, never through a redirect (its target would be
// unchecked), with a timeout and a byte cap. Used for ownership checks now and watch feeds later.

function ipv4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const p = m.slice(1).map(Number);
  return p.every((n) => n <= 255) ? p : null;
}

function privateV4([a, b]) {
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

// URL.hostname keeps IPv6 brackets. Any IPv6 literal that is unspecified, loopback, unique-local,
// link-local or IPv4-mapped is refused; public IPv6 literals are allowed.
function privateV6(host) {
  const h = host.slice(1, -1).toLowerCase();
  return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("::ffff:");
}

export function unsafeHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h.startsWith("[")) return privateV6(h);
  const v4 = ipv4(h);
  return v4 ? privateV4(v4) : false;
}

async function readCapped(res, maxBytes) {
  const reader = res.body?.getReader?.();
  if (!reader) {
    const text = await res.text();
    return new TextEncoder().encode(text).length > maxBytes ? null : text;
  }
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

export async function safeFetchText(url, { fetchImpl = fetch, timeoutMs = 8000, maxBytes = 4096, allowLoopback = false } = {}) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return { ok: false, reason: "unsafe_url" };
  }
  const loopback = allowLoopback && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
  if (!(u.protocol === "https:" || (loopback && u.protocol === "http:"))) return { ok: false, reason: "unsafe_url" };
  if (u.username || u.password || (!loopback && unsafeHost(u.hostname))) return { ok: false, reason: "unsafe_url" };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await fetchImpl(u.href, { redirect: "manual", signal: abort.signal, headers: { accept: "text/plain" } });
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) return { ok: false, reason: "redirects" };
    if (res.status === 404) return { ok: false, reason: "not_found" };
    if (!res.ok) return { ok: false, reason: "http_error" };
    const text = await readCapped(res, maxBytes);
    return text === null ? { ok: false, reason: "too_large" } : { ok: true, text };
  } catch {
    return { ok: false, reason: abort.signal.aborted ? "timeout" : "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}
