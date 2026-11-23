// The shared logic of a window write: one request key per window, one submit at a time,
// refusals keep the form open, a lost response is an unknown outcome (never retried).
import { validDetails } from "./write-form.js";

export const UNKNOWN = "We could not confirm the result. Do not retry; check the receipt link or ask the site.";

export function hostOf(origin) {
  try { return new URL(origin).host; } catch { return "another site"; }
}

export async function getJson(fetchImpl, url) {
  return (await fetchImpl(url, { cache: "no-store" })).json();
}

// post(details, key) → server JSON; success(r) → {result, doneLines, receiptUrl}.
export function runWindow({ spec, render, fetchImpl, post, success, cancelReason }) {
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
        resolve(done.result);
        return { ok: true, reference: r.reference, doneLines: done.doneLines, receiptUrl: done.receiptUrl };
      },
      onCancel() {
        if (settled) return;
        settled = true;
        resolve({ ok: false, reason: cancelReason });
      },
    });
  });
}
