"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { changeLine, type ChangeItem } from "@/lib/agentic/diff.js";

// One plain line per change lives in diff.js so plain modules (Drift Guard) share it.
export { changeLine };

type Pending = { items: ChangeItem[]; resolve: (ok: boolean) => void };

// Before a changed site is saved again, the user sees exactly what changed (spec §7: re-consent
// when published artifacts change). Keeping the old version is the default; Escape keeps it too.
export function useChangeReview() {
  const [pending, setPending] = useState<Pending | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  const review = useCallback((items: ChangeItem[]) => new Promise<boolean>((resolve) => setPending({ items, resolve })), []);

  const decide = useCallback(
    (ok: boolean) => {
      if (!pending) return;
      pending.resolve(ok);
      setPending(null);
    },
    [pending],
  );

  useEffect(() => {
    if (!pending) return;
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") decide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pending, decide]);

  const dialog = pending ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="change-title" className="w-full max-w-lg space-y-4 rounded-xl border border-divider bg-surface p-5 text-sm">
        <h2 id="change-title" className="text-base font-semibold">
          This site changed
        </h2>
        <p className="text-muted">Its published files differ from the version you imported. Review what changed before saving it.</p>
        <ul className="max-h-64 space-y-1 overflow-auto">
          {pending.items.map((item, i) => (
            <li key={i} className="break-all font-mono text-xs">
              {changeLine(item)}
            </li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <button ref={keepRef} type="button" onClick={() => decide(false)} className="rounded-md border border-divider px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion">
            Keep the old version
          </button>
          <button type="button" onClick={() => decide(true)} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal outline-none focus-visible:ring-2 focus-visible:ring-ivory">
            Save the new version
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { review, dialog };
}
