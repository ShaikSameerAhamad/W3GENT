"use client";
// Where an alert lands (from a notification, the Inbox or the wait). Marked seen when opened;
// W3GENT rechecks before offering the site's action. A two-site alert shows both steps in order.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import WatchEventAct from "@/components/app/WatchEventAct";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import { useChangeReview } from "@/components/app/ChangeReview";
import { prepareSite } from "@/components/wait/SentenceBuilder";
import { followupFor } from "@/lib/app/followup.js";
import { nowWords, waitTitle, watchTitle } from "@/lib/app/wait-words.js";
import { isShop, type Watch, type WatchEvent } from "@/components/app/watch";
import { PageHead } from "@/components/ui/Panel";
import { ButtonLink } from "@/components/ui/Button";
import { Empty, LoadError } from "@/components/ui/Empty";
import Skeleton from "@/components/app/Skeleton";

type Step = { watch: Watch; event: WatchEvent; followup: Capability | null; source: Capability | null };

export default function AlertPage() {
  const { id, eid } = useParams<{ id: string; eid: string }>();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [data, setData] = useState<{ steps: Step[] } | "missing" | "failed" | null>(null);

  const load = useCallback(async () => {
    setData(null);
    // The alert itself, read by id (not searched among the wait's latest alerts).
    const [w, c] = await Promise.all([apiJson(`/api/watches/${encodeURIComponent(id)}/events/${encodeURIComponent(eid)}`), apiJson("/api/capabilities")]);
    const watch = w.data?.watch as Watch | undefined;
    const event = w.data?.event as WatchEvent | undefined;
    if (!w.ok) return setData(w.status === 404 || w.status === 400 ? "missing" : "failed");
    if (!watch || !event) return setData("missing");
    const step = (s: { watch: Watch; event: WatchEvent }): Step => {
      const caps = c.data?.capabilities as Capability[] | undefined;
      // The site's own read behind the wait (its open slots), to offer free times to pick.
      return { ...s, followup: followupFor(s.watch, caps), source: followupFor({ ...s.watch, followupAction: s.watch.actionName }, caps) };
    };
    const partner = w.data?.partner as { watch: Watch; event: WatchEvent } | undefined;
    const steps = [step({ watch, event }), ...(partner ? [step(partner)] : [])];
    // The same order whichever of the two alerts was opened.
    setData({ steps: steps.sort((a, b) => Number(Boolean(a.event.pairSecondary)) - Number(Boolean(b.event.pairSecondary))) });
    if (!event.seenAt) void apiJson(`/api/watches/${watch.id}/events/${event.id}/seen`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  }, [id, eid]);
  useEffect(() => {
    void load();
  }, [load]);

  const first = data && typeof data === "object" ? data.steps[0] : null;
  const pair = Boolean(data && typeof data === "object" && data.steps.length > 1);
  return (
    <div className="max-w-3xl">
      {dialog}
      {changeDialog}
      <PageHead title={first ? (pair ? "Both came true" : watchTitle(first.watch)) : "Alert"} meta={first ? `${pair ? "Two sites, one alert" : first.watch.provider.name} · ${new Date(first.event.createdAt).toLocaleString()}` : undefined}>
        <Link href={`/app/waits/${encodeURIComponent(id)}`} className="text-[13px] text-dim hover:text-ink">
          This wait
        </Link>
      </PageHead>
      {data === "missing" ? (
        <Empty action={<ButtonLink href="/app/inbox" size="sm">Open Inbox</ButtonLink>}>This alert isn&apos;t in this browser&apos;s workspace. Alerts open in the browser that set the wait.</Empty>
      ) : null}
      {data === "failed" ? <LoadError what="this alert" onRetry={() => void load()} /> : null}
      {data === null ? <Skeleton shape="lines" count={4} /> : null}
      {data && typeof data === "object"
        ? data.steps.map((s, i) => (
            <section key={s.event.id} data-testid="alert-step" className={isShop(s.watch) ? "mb-6 space-y-3" : "u-pn mb-6 space-y-3 p-5"}>
              {pair ? (
                <>
                  <h2 className="text-xs font-semibold tracking-wide text-faint uppercase">
                    Step {i + 1} of {data.steps.length} · {s.watch.provider.name}
                  </h2>
                  <h3 className="text-lg font-semibold">{waitTitle(s.watch)}</h3>
                </>
              ) : null}
              {isShop(s.watch) ? null : (
                  <p data-testid="alert-evidence" className="text-sm text-dim">
                    {nowWords(s.watch.field, s.event.observed)} when W3GENT&apos;s server checked at {new Date(s.event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
                  </p>
              )}
              <WatchEventAct
                watch={s.watch}
                event={s.event}
                followup={s.followup}
                source={s.source}
                ask={ask}
                simple
                onPrepare={async () => {
                  const got = await prepareSite(s.watch.provider.origin, ask, review);
                  if ("problem" in got) return got.problem;
                  await load();
                  return null;
                }}
              />
            </section>
          ))
        : null}
    </div>
  );
}
