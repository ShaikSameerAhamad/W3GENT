// Turning watch notifications on and off in this browser: a service worker at /sw.js, the
// browser's permission (asked inside the visitor's click), a push subscription made with
// W3GENT's public VAPID key, and the subscription stored (encrypted) by W3GENT's server.
export const STORE = "w3g_push_sub_v1";

export function urlBase64ToUint8Array(s) {
  const b64 = String(s).replaceAll("-", "+").replaceAll("_", "/") + "===".slice((String(s).length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export function pushSupport(win = globalThis) {
  if (!win?.navigator?.serviceWorker || !win.PushManager || !win.Notification) return "unsupported";
  return win.Notification.permission === "denied" ? "denied" : "supported";
}

const fetchJson = async (fetchImpl, url, init) => {
  try {
    const r = await fetchImpl(url, { cache: "no-store", ...init });
    return { ok: r.ok, data: await r.json().catch(() => null) };
  } catch {
    return { ok: false, data: null };
  }
};

// Call from a click: the permission prompt must come from the visitor's own gesture.
export async function subscribe({ win = globalThis, fetchImpl = (...a) => fetch(...a) } = {}) {
  if (pushSupport(win) === "unsupported") return { ok: false, reason: "unsupported" };
  const permission = await win.Notification.requestPermission();
  if (permission !== "granted") return { ok: false, reason: permission === "denied" ? "denied" : "dismissed" };
  const key = await fetchJson(fetchImpl, "/api/push/key");
  if (!key.ok || typeof key.data?.publicKey !== "string") return { ok: false, reason: "push_unavailable" };
  const reg = await win.navigator.serviceWorker.register("/sw.js");
  await win.navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key.data.publicKey) });
  const { endpoint, keys } = sub.toJSON();
  const saved = await fetchJson(fetchImpl, "/api/push/subscriptions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint, keys: { p256dh: keys?.p256dh, auth: keys?.auth } }) });
  if (!saved.ok) {
    await sub.unsubscribe().catch(() => {});
    return { ok: false, reason: saved.data?.reason || "backend_unavailable" };
  }
  const id = saved.data.subscription.id;
  try {
    win.localStorage.setItem(STORE, id);
  } catch {}
  return { ok: true, id };
}

// The same, but never waits longer than `ms` for an answer: an ignored prompt (Firefox keeps it
// pending) gives { ok: false, reason: "no_answer" }; the subscription still completes if they answer later.
export function subscribeWithin(ms, opts) {
  return Promise.race([subscribe(opts).catch(() => ({ ok: false, reason: "failed" })), new Promise((r) => setTimeout(() => r({ ok: false, reason: "no_answer" }), ms))]);
}

export async function unsubscribe({ win = globalThis, fetchImpl = (...a) => fetch(...a) } = {}) {
  let id = null;
  try {
    id = win.localStorage.getItem(STORE);
  } catch {}
  if (id) await fetchJson(fetchImpl, `/api/push/subscriptions/${id}`, { method: "DELETE" });
  const reg = await win.navigator?.serviceWorker?.getRegistration?.("/");
  const sub = await reg?.pushManager?.getSubscription();
  await sub?.unsubscribe().catch(() => {});
  try {
    win.localStorage.removeItem(STORE);
  } catch {}
  return { ok: true };
}

// "on" only when this browser holds a subscription and W3GENT's server still has it for this
// workspace (a cleared workspace or a dropped subscription means "off").
export async function pushState(win = globalThis, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const support = pushSupport(win);
  if (support !== "supported") return support;
  const reg = await win.navigator.serviceWorker.getRegistration("/").catch(() => null);
  const sub = await reg?.pushManager?.getSubscription().catch(() => null);
  let id = null;
  try {
    id = win.localStorage.getItem(STORE);
  } catch {}
  if (!sub || !id) return "off";
  const held = await fetchJson(fetchImpl, "/api/push/subscriptions");
  return held.ok && (held.data?.subscriptions || []).some((s) => s.id === id) ? "on" : "off";
}
