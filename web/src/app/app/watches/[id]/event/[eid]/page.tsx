"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import WatchEventAct from "@/components/app/WatchEventAct";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import type { Watch, WatchEvent } from "@/components/app/watch";

// Where a watch notification lands. It's marked seen when opened.
export default function WatchEventPage() {
  const { id, eid } = useParams<{ id: string; eid: string }>();
  const { ask, dialog } = useConsent();
  type Step = { watch: Watch; event: WatchEvent; followup: Capability | null };
  const [data, setData] = useState<{ steps: Step[] } | "missing" | null>(null);

  useEffect(() => {
    void (async () => {
      // The alert itself, read by id (not searched among the watch's latest events).
      const [w, c] = await Promise.all([apiJson(`/api/watches/${encodeURIComponent(id)}/events/${encodeURIComponent(eid)}`), apiJson("/api/capabilities")]);
      const watch = w.data?.watch as Watch | undefined;
      const event = w.data?.event as WatchEvent | undefined;
      if (!w.ok || !watch || !event) return setData("missing");
      const step = (s: { watch: Watch; event: WatchEvent }): Step => ({ ...s, followup: s.watch.siteId ? (((c.data?.capabilities as Capability[]) ?? []).find((x) => x.siteId === s.watch.siteId && x.actionName === s.watch.followupAction) ?? null) : null });
      const partner = w.data?.partner as { watch: Watch; event: WatchEvent } | undefined;
      const steps = [step({ watch, event }), ...(partner ? [step(partner)] : [])];
      // The same order whichever of the two alerts was opened.
      setData({ steps: steps.sort((a, b) => Number(Boolean(a.event.pairSecondary)) - Number(Boolean(b.event.pairSecondary))) });
      if (!event.seenAt) void apiJson(`/api/watches/${watch.id}/events/${event.id}/seen`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    })();
  }, [id, eid]);

  return (
    <div className="space-y-4">
      {dialog}
      <Link href={`/app/watches/${encodeURIComponent(id)}`} className="text-sm text-muted underline-offset-4 hover:underline">
        ← This watch
      </Link>
      {data === "missing" ? <p className="text-sm">This alert isn&apos;t in this browser&apos;s workspace. Alerts open in the browser that set the watch.</p> : null}
      {data === null ? <p className="text-sm text-muted">Loading…</p> : null}
      {data && data !== "missing"
        ? data.steps.map((s, i) => (
            <section key={s.event.id} data-testid="alert-step" className="space-y-3">
              {data.steps.length > 1 ? (
                <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
                  Step {i + 1} of {data.steps.length} · {s.watch.provider.name}
                </h2>
              ) : null}
              <WatchEventAct watch={s.watch} event={s.event} followup={s.followup} ask={ask} />
            </section>
          ))
        : null}
    </div>
  );
}
