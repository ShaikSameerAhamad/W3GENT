// The embed ⇄ host page envelope (w3gent.embed/v1). The host's snippet says "hello" with a nonce;
// the browser tells the embed which origin sent it, which is how the embed learns its host. After
// that, messages go to that origin only and carry the nonce. They never carry a reference,
// inputs or results: only readiness, height and a status word.
export const PROTOCOL = "w3gent.embed/v1";
export const STATUSES = ["loaded", "revoked", "paused", "withdrawn", "unavailable", "confirmed", "cancelled", "unknown", "failed"];
const NONCE = /^[A-Za-z0-9_-]{16,64}$/;

const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/;

// "*" means any https host; a W3GENT served from this computer (tests) also accepts loopback hosts.
function allowedHost(origin, allowed, allowLoopback = false) {
  if (typeof origin !== "string" || origin === "null") return false;
  if (allowed === "*") return /^https:\/\/[^/]+$/.test(origin) || (allowLoopback && LOOPBACK.test(origin));
  return Array.isArray(allowed) && allowed.includes(origin);
}

export function acceptHello(event, { parent, allowed, allowLoopback = false }) {
  const d = event?.data;
  if (!event || event.source !== parent || !d || d.protocol !== PROTOCOL || d.type !== "hello" || typeof d.nonce !== "string" || !NONCE.test(d.nonce)) return null;
  return allowedHost(event.origin, allowed, allowLoopback) ? event.origin : null;
}

export function guessHost(loc, allowed, { allowLoopback = false } = {}) {
  const first = loc?.ancestorOrigins?.[0];
  return first && allowedHost(first, allowed, allowLoopback) ? first : null;
}

export function post(target, origin, type, nonce, data = {}) {
  const msg = { protocol: PROTOCOL, type, nonce };
  if (type === "status") {
    if (!STATUSES.includes(data.status)) return;
    msg.status = data.status;
  } else if (type === "resize") {
    msg.height = Math.max(0, Math.min(2000, Math.round(Number(data.height) || 0)));
  } else if (type !== "ready") return;
  target.postMessage(msg, origin);
}
