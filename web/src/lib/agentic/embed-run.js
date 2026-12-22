// Running a shared capability from an embed, in the viewer's browser, on W3GENT's origin:
// - a read goes through the provider's bridge in a hidden frame, after checking the bridge's live
//   catalog still shares the action with the same effect;
// - a write goes through the provider's own window (the provider confirms and keeps the receipt),
//   once, never retried: a lost answer is "unknown".
// `Client` is the runtime's ActionBridgeClient (or a test double).
const REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;

// One live read. A bridge that doesn't answer gets one more try with a fresh connection (a cold
// provider page can miss the first handshake); `signal` stops a read nobody is waiting for.
export async function runRead({ bridgeUrl, actionName, effect, args, Client, signal, retryMs = 1200 }) {
  const cancelled = { ok: false, reason: "cancelled" };
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) return cancelled;
    const r = await readOnce({ bridgeUrl, actionName, effect, args, Client, signal });
    if (signal?.aborted) return cancelled;
    if (r.reason !== "bridge_unavailable" || attempt >= 1) return r;
    if (retryMs) await new Promise((done) => setTimeout(done, retryMs));
  }
}

async function readOnce({ bridgeUrl, actionName, effect, args, Client, signal }) {
  const client = new Client(bridgeUrl);
  let closed = false;
  const stop = () => {
    if (!closed) client.dispose();
    closed = true;
  };
  signal?.addEventListener("abort", stop, { once: true });
  try {
    try {
      await client.connect(false, signal);
    } catch (e) {
      return { ok: false, reason: "bridge_unavailable", detail: String(e?.message || e) };
    }
    let catalog;
    try {
      catalog = await client.request("catalog");
    } catch (e) {
      return { ok: false, reason: "bridge_unavailable", detail: String(e?.message || e) };
    }
    const entry = Array.isArray(catalog) ? catalog.find((c) => c?.name === actionName) : null;
    if (!entry) return { ok: false, reason: "not_shared", detail: "The provider's bridge no longer shares this action." };
    if (entry.effect !== effect) return { ok: false, reason: "effect_changed", detail: "The provider changed what this action does." };
    try {
      const value = await client.request("execute", { name: actionName, args, requestId: crypto.randomUUID() });
      return { ok: true, rows: flattenResult(value), value };
    } catch (e) {
      return { ok: false, reason: "failed", detail: String(e?.message || e).slice(0, 300) };
    }
  } finally {
    signal?.removeEventListener("abort", stop);
    stop();
  }
}

export function classifyWrite(v) {
  if (v instanceof Error) {
    const m = String(v.message || "");
    if (/outcome unknown|timed out|closed/i.test(m)) return { outcome: "unknown", detail: m.slice(0, 300) };
    if (/declined|cancel/i.test(m)) return { outcome: "cancelled", detail: m.slice(0, 300) };
    return { outcome: "failed", detail: m.slice(0, 300) };
  }
  if (v && v.ok === true && typeof v.reference === "string" && REFERENCE.test(v.reference)) {
    // The provider's receipt check link (design 7.15); the Worker checks its origin and the rest.
    const verifyUrl = typeof v.verifyUrl === "string" && v.verifyUrl.length <= 500 ? { verifyUrl: v.verifyUrl } : {};
    return { outcome: "confirmed", reference: v.reference, ...(typeof v.summary === "string" ? { summary: v.summary.slice(0, 200) } : {}), ...verifyUrl };
  }
  if (v && v.outcome === "unknown") return { outcome: "unknown", detail: String(v.reason || "").slice(0, 300) };
  const reason = String(v?.reason || "");
  if (v && v.ok === false && /declined|cancel/i.test(reason)) return { outcome: "cancelled", detail: reason.slice(0, 300) };
  return { outcome: "failed", detail: reason.slice(0, 300) || "The provider didn't confirm it." };
}

// Must be called inside the viewer's click: connect(true) opens the provider's window at once.
// requested_from is W3GENT's report of the host page: it never comes from typed or preset inputs.
export const viewerFields = (fields) => fields.filter((f) => f.name !== "requested_from");

export async function runWrite({ bridgeUrl, actionName, args, requestedFrom, Client }) {
  const client = new Client(bridgeUrl);
  const { requested_from: _typed, ...clean } = args ?? {};
  void _typed;
  try {
    await client.connect(true);
    const value = await client.request("execute", { name: actionName, args: requestedFrom ? { ...clean, requested_from: requestedFrom } : clean, requestId: crypto.randomUUID() });
    return classifyWrite(value);
  } catch (e) {
    return classifyWrite(e instanceof Error ? e : new Error(String(e)));
  } finally {
    client.dispose();
  }
}

// Primitive leaves at most three steps deep, as label/value rows for display (never HTML).
export function flattenResult(value) {
  const rows = [];
  const show = (v) => (v === null ? "—" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v).slice(0, 300));
  const walk = (v, path) => {
    if (rows.length >= 40) return;
    if (v === null || typeof v !== "object") {
      if (v !== undefined) rows.push({ label: path.join(".") || "result", value: show(v) });
      return;
    }
    if (path.length >= 3) return;
    const entries = Array.isArray(v) ? v.map((x, i) => [String(i + 1), x]) : Object.entries(v);
    for (const [k, x] of entries) walk(x, [...path, k]);
  };
  walk(value, []);
  return rows.slice(0, 40);
}

// What an embed or share link reports about one call (design 7.15): framed is an embed, a full
// page is a share link.
export const eventBody = (kind, framed) => ({ kind, via: framed ? "embed" : "link" });
