"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const STORE = "w3g_consent_v1";

// Whether this browser session already allowed contacting the origin (so asking is silent).
export function remembered(origin: string): boolean {
  try {
    const list = JSON.parse(sessionStorage.getItem(STORE) || "[]");
    return Array.isArray(list) && list.includes(origin);
  } catch {
    return false;
  }
}

function remember(origin: string) {
  try {
    const list = JSON.parse(sessionStorage.getItem(STORE) || "[]");
    const next = Array.isArray(list) ? list : [];
    if (!next.includes(origin)) next.push(origin);
    sessionStorage.setItem(STORE, JSON.stringify(next));
  } catch {}
}

type Extra = { redirectFrom?: string };
type Pending = { origin: string; purpose: string; extra: Extra; resolve: (ok: boolean) => void };

// W3GENT's consent card: nothing contacts another site's origin until the user allows it.
// An approval is remembered for that origin for this browser session only; a denial sends nothing.
export function useConsent() {
  const [queue, setQueue] = useState<Pending[]>([]);
  const pending = queue[0] ?? null;
  const denyRef = useRef<HTMLButtonElement>(null);

  // A redirect's destination is unknown until it is followed, so that question is never remembered.
  const ask = useCallback((origin: string, purpose: string, extra: Extra = {}) => {
    if (!extra.redirectFrom && remembered(origin)) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => setQueue((q) => [...q, { origin, purpose, extra, resolve }]));
  }, []);

  const decide = useCallback(
    (ok: boolean) => {
      if (!pending) return;
      if (ok && !pending.extra.redirectFrom) remember(pending.origin);
      pending.resolve(ok);
      // A waiting question about the same origin is answered by the same yes.
      const same = (p: Pending) => ok && !pending.extra.redirectFrom && !p.extra.redirectFrom && p.origin === pending.origin;
      // Answered inside the update, so one added since this render is never dropped unanswered.
      setQueue((q) => {
        const rest = q.slice(1);
        rest.filter(same).forEach((p) => p.resolve(true));
        return rest.filter((p) => !same(p));
      });
    },
    [pending],
  );

  useEffect(() => {
    if (!pending) return;
    denyRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") decide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, decide]);

  const dialog = pending ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="consent-title" className="w-full max-w-md space-y-4 rounded-xl border border-divider bg-surface p-5 text-sm">
        <h2 id="consent-title" className="text-base font-semibold">
          Contact another site?
        </h2>
        {pending.extra.redirectFrom ? (
          <p>
            <span className="break-all font-mono text-vermilion">{pending.extra.redirectFrom}</span> redirects somewhere else. W3GENT can {pending.purpose}.
          </p>
        ) : (
          <p>
            W3GENT will contact <span className="break-all font-mono text-vermilion">{pending.origin}</span> to {pending.purpose}
            {/[.!?"]$/.test(pending.purpose) ? "" : "."}
          </p>
        )}
        <p className="text-muted">Nothing is sent until you allow it. W3GENT sends no cookies or keys to that site.</p>
        <div className="flex justify-end gap-2">
          <button ref={denyRef} type="button" onClick={() => decide(false)} className="rounded-md border border-divider px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
            Don&apos;t allow
          </button>
          <button type="button" onClick={() => decide(true)} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory">
            Allow
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { ask, dialog };
}
