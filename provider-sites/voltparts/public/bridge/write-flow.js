// The shared logic of a window write: one request key per window, one submit at a time,
// refusals keep the form open, a lost response is an unknown outcome (never retried).
import { validDetails } from "./write-form.js";

export const UNKNOWN = "We could not confirm the result. Do not retry; check the receipt link or ask the site.";

export function hostOf(origin) {
  try { return new URL(origin).host; } catch { return "another site"; }
}

// For a write W3GENT opens from an embed: the host page's origin as W3GENT reports it. Shown only
// when it's a plain https (or loopback) origin other than the caller's; it's the caller's claim.
export function requestedFrom(callerOrigin, value) {
  if (typeof value !== "string" || value.length > 200) return null;
  let u;
  try { u = new URL(value); } catch { return null; }
  const loopback = u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname);
  if (!(u.protocol === "https:" || loopback) || u.origin !== value || value === callerOrigin) return null;
  return u.host;
}

export async function getJson(fetchImpl, url) {
  return (await fetchImpl(url, { cache: "no-store" })).json();
}

// How long the window stays on the receipt before the result goes back (the calling runtime
// closes the window then). Well inside the runtime's 3-minute limit for the whole action.
export const HOLD_MS = 15000;

// post(details, key) → server JSON; success(r) → {result, doneLines, receiptUrl}.
export function runWindow({ spec, render, fetchImpl, post, success, cancelReason, holdMs = HOLD_MS, storage = globalThis.localStorage }) {
  return new Promise((resolve) => {
    const key = crypto.randomUUID();
    let busy = false;
    let settled = false;
    render(spec, {
      async onConfirm(details) {
        if (busy || settled) return { ok: false, errors: {} };
        const errors = validDetails(details);
        if (Object.keys(errors).length) return { ok: false, errors };
        busy = true;
        let r;
        try {
          r = await post(fetchImpl, details, key);
        } catch {
          settled = true;
          resolve({ ok: false, outcome: "unknown", reason: UNKNOWN });
          return { ok: false, final: true, message: UNKNOWN };
        } finally {
          busy = false;
        }
        if (!r || !r.ok) return { ok: false, errors: { request: r?.reason || "The site refused this request." } };
        settled = true;
        const done = success(r);
        // Keep the receipt, with its proof, on this site, as the page's own booking flow does.
        try { storage?.setItem("demo-receipt-" + r.reference, JSON.stringify(r)); } catch {}
        // Answer the caller only once the visitor has seen the receipt: closing it, or the hold, ends it.
        let answered = false;
        const close = () => { if (!answered) { answered = true; clearTimeout(timer); resolve(done.result); } };
        const timer = setTimeout(close, holdMs);
        return { ok: true, reference: r.reference, doneLines: done.doneLines, receiptUrl: done.receiptUrl, holdMs, close };
      },
      onCancel() {
        if (settled) return;
        settled = true;
        resolve({ ok: false, reason: cancelReason });
      },
    });
  });
}
