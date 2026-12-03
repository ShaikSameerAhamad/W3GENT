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
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 || // this network, private, loopback, multicast and reserved
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) // benchmarking
  );
}

// Expands an IPv6 literal (URL.hostname form, brackets removed) to eight 16-bit groups.
function ipv6Groups(h) {
  const [head, tail] = h.includes("::") ? h.split("::") : [h, null];
  const parse = (part) => (part ? part.split(":").map((g) => parseInt(g, 16)) : []);
  const left = parse(head);
  const right = tail === null ? [] : parse(tail);
  const groups = tail === null ? left : [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
  return groups.length === 8 && groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff) ? groups : null;
}

// Refused: unspecified, loopback, unique-local, link-local, multicast, and every form that wraps an
// IPv4 address (mapped, compatible, NAT64, 6to4) since its target can't be checked as IPv6.
function privateV6(host) {
  const g = ipv6Groups(host.slice(1, -1).toLowerCase());
  if (!g) return true;
  const zeros = (from, to) => g.slice(from, to).every((x) => x === 0);
  if (zeros(0, 6)) return true; // ::, ::1 and IPv4-compatible ::a.b.c.d
  if (zeros(0, 5) && g[5] === 0xffff) return true; // IPv4-mapped
  if (g[0] === 0x64 && g[1] === 0xff9b) return true; // NAT64
  if (g[0] === 0x2002) return true; // 6to4
  if ((g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xff00) === 0xff00) return true;
  return false;
}

export function unsafeHost(hostname) {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h.startsWith("[")) return privateV6(h);
  const v4 = ipv4(h);
  return v4 ? privateV4(v4) : false;
}

async function readCappedBytes(res, maxBytes) {
  // A declared size over the cap is refused before anything is read.
  if (Number(res.headers?.get?.("content-length")) > maxBytes) return null;
  const reader = res.body?.getReader?.();
  if (!reader) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > maxBytes ? null : buf;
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
  return bytes;
}

async function readCapped(res, maxBytes) {
  const bytes = await readCappedBytes(res, maxBytes);
  return bytes === null ? null : new TextDecoder().decode(bytes);
}

export function safeFetchText(url, opts = {}) {
  return safeFetch(url, opts, false);
}

// The same rules, for binary files such as a WebAgentica agent.pkg (Plan 7b): { ok, bytes, headers }.
export function safeFetchBytes(url, opts = {}) {
  return safeFetch(url, { accept: "application/octet-stream", ...opts }, true);
}

async function safeFetch(url, { fetchImpl = fetch, timeoutMs = 8000, maxBytes = 4096, allowLoopback = false, headers = {}, accept = "text/plain" } = {}, asBytes) {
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
    const res = await fetchImpl(u.href, { redirect: "manual", signal: abort.signal, headers: { accept, ...headers } });
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) return { ok: false, reason: "redirects" };
    if (res.status === 404) return { ok: false, reason: "not_found" };
    if (!res.ok) return { ok: false, reason: "http_error", status: res.status };
    if (asBytes) {
      const bytes = await readCappedBytes(res, maxBytes);
      return bytes === null ? { ok: false, reason: "too_large" } : { ok: true, bytes, headers: res.headers };
    }
    const text = await readCapped(res, maxBytes);
    return text === null ? { ok: false, reason: "too_large" } : { ok: true, text, headers: res.headers };
  } catch (e) {
    // A Worker invocation's own subrequest budget ran out: not the site's fault.
    if (/too many subrequests/i.test(String(e?.message || ""))) return { ok: false, reason: "subrequest_limit" };
    return { ok: false, reason: abort.signal.aborted ? "timeout" : "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}
