"use client";
// The journey after Start: waiting (live), the alert, the provider's own window, the receipt.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Progress from "@/components/wait/Progress";
import { EXAMPLES } from "@/components/wait/WaitDoor";
import WatchEventAct from "@/components/app/WatchEventAct";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import { countStep, isDemoItem, itemName, matchExample, stage } from "@/lib/app/wait.js";
import { ERROR_WORDS, type Watch, type WatchEvent } from "@/components/app/watch";

type Data = { watch: Watch; events: WatchEvent[] };
const POLL_MS = 8000;
const RESTOCK: Record<string, string> = {
  demo_used_up: "The demo has been used up for today.",
  rate_limited: "You've restocked a lot today. Try again tomorrow.",
};
const ago = (iso: string | null, now: number) => {
  if (!iso) return "not yet";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return "just now";
  return s < 90 ? `${s} seconds ago` : `${Math.round(s / 60)} minutes ago`;
};

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const what = (action: string | null) => (/^reserve/.test(action ?? "") ? "reservation" : /^book/.test(action ?? "") ? "booking" : "request");

export default function Journey() {
  const { id } = useParams<{ id: string }>();
  const { ask, dialog } = useConsent();
  const [data, setData] = useState<Data | "missing" | null>(null);
  const [followup, setFollowup] = useState<Capability | null | undefined>(undefined);
  const [reference, setReference] = useState<string | null>(null);
  const [restock, setRestock] = useState<{ busy?: boolean; text?: string; done?: boolean }>({});
  const [now, setNow] = useState(() => Date.now());
  const told = useRef<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  // The alert the person set aside because the item was gone again; a newer one shows itself.
  const [dismissed, setDismissed] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await apiJson(`/api/watches/${encodeURIComponent(id)}`).catch(() => null);
    setNow(Date.now());
    if (r?.status === 404) return setData("missing");
    setUnreadable(!r?.ok);
    if (r?.ok) setData({ watch: r.data!.watch as Watch, events: (r.data!.events as WatchEvent[]) ?? [] });
  }, [id]);

  const newest = data && data !== "missing" ? data.events[0] : undefined;
  const staged = data && data !== "missing" ? stage(data.events) : null;
  const at = staged === "alert" && newest?.id === dismissed ? "waiting" : staged;
  useEffect(() => {
    void load();
  }, [load]);
  // While waiting, the page changes by itself; no reload and no notification needed.
  useEffect(() => {
    if (at !== "waiting") return;
    // A hidden tab asks for nothing; it catches up when it is looked at again.
    const t = setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [at, load]);

  const watch = data && data !== "missing" ? data.watch : null;
  const event = data && data !== "missing" ? data.events[0] : undefined;
  useEffect(() => {
    if (!watch || !event || told.current === event.id) return;
    told.current = event.id;
    void countStep("alert");
    if (!event.seenAt) void apiJson(`/api/watches/${watch.id}/events/${event.id}/seen`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    void apiJson("/api/capabilities").then((c) => setFollowup(((c.data?.capabilities as Capability[]) ?? []).find((x) => x.siteId === watch.siteId && x.actionName === watch.followupAction) ?? null));
  }, [watch, event]);

  if (data === "missing") {
    return (
      <p className="text-sm">
        This wait isn&apos;t in this browser. <Link href="/app/wait" className="underline">Wait for something</Link>
      </p>
    );
  }
  if (!data || !watch) {
    return unreadable ? (
      <div role="alert" className="space-y-3 text-sm">
        <p>W3GENT couldn&apos;t load this wait just now. It is still running.</p>
        <button type="button" className="ws-ghost" onClick={() => void load()}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="text-sm text-dim">
        Loading…
      </p>
    );
  }

  const example = matchExample(watch, EXAMPLES);
  const demo = Boolean(example?.demoItem) && isDemoItem(watch.itemValue);
  const title = example ? example.title : watch.describe.title;
  const done = at === "done" || reference !== null;
  const finished = data.events.find((e) => e.latestAttempt?.status === "confirmed");
  const confirmed = reference || finished?.latestAttempt?.providerReference || null;
  const unit = watch.field === "stock" ? "in stock" : watch.field === "days_to_next_slot" ? "days to the next slot" : watch.field;
  const troubled = watch.stale || watch.failures > 0;

  const doRestock = async () => {
    setRestock({ busy: true });
    const r = await apiJson(`/api/watches/${watch.id}/demo-restock`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (r.ok) return setRestock({ done: true, text: "Restocked. The alert arrives within about a minute." });
    setRestock({ text: RESTOCK[String(r.data?.reason || "")] ?? "Couldn't restock just now. Try again." });
  };

  return (
    <div className="mx-auto max-w-[640px] space-y-5 py-2 desk:py-8">
      {dialog}
      <Link href="/app/wait" className="text-sm text-dim hover:text-ink">
        ‹ Wait for something
      </Link>
      <Progress at={done ? 3 : at === "waiting" ? 0 : 1} />
      <p aria-live="polite" className="sr-only">
        {done ? "Done." : at === "alert" ? "It's here. You can confirm now." : ""}
      </p>

      {done ? (
        <section data-testid="wait-done" className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-[-0.02em]">Done. We did the waiting.</h1>
          <p className="text-sm text-dim">
            {watch.provider.name} has your {what(watch.followupAction)}.
          </p>
          <dl className="ws-panel divide-y divide-line px-5 py-1 text-sm">
            {[
              [`${watch.provider.name}'s reference`, confirmed ?? "—"],
              ["Started waiting", clock(watch.createdAt)],
              ["It became available", clock(event?.createdAt ?? null)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-faint">{k}</dt>
                <dd className="text-right break-all">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/app/receipts" className="ws-btn px-5 py-3">
              See your receipt
            </Link>
            <Link href="/app/wait" className="ws-ghost px-4 py-3">
              Wait for something else
            </Link>
          </div>
          {example?.id === "part" ? (
            <div className="ws-panel flex flex-wrap items-center gap-3 p-4">
              <p className="min-w-0 flex-1 text-sm">
                Need it fitted too? <span className="block text-[12.5px] text-faint">Mendwell repairs the same phones.</span>
              </p>
              <a href={EXAMPLES[1].provider} target="_blank" rel="noopener" className="ws-ghost">
                Book at Mendwell
              </a>
            </div>
          ) : null}
        </section>
      ) : at === "waiting" ? (
        <section data-testid="wait-waiting" className="space-y-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-[13px] font-medium text-good">
              <span className="size-2 rounded-full bg-good motion-safe:animate-pulse" aria-hidden="true" />
              {watch.status === "active" ? "Waiting for you" : watch.status === "paused" ? "Paused" : "Stopped: the site no longer shares this"}
            </p>
            <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
            <p className="text-sm text-dim">
              {demo ? itemName(watch.itemValue) + " from " : ""}
              {watch.provider.name}. You can close this tab.
            </p>
          </div>
          {troubled ? (
            <p role="alert" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm">
              <b>Couldn&apos;t check just now</b> ({ERROR_WORDS[watch.lastError ?? ""] ?? "the site didn't answer"}). Last good value: {watch.lastValue ?? "none"}, {ago(watch.lastOkAt, now)}. W3GENT keeps trying.
            </p>
          ) : null}
          <dl className="ws-panel divide-y divide-line px-5 py-1 text-sm">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">Last check</dt>
              <dd data-testid="wait-last-check">{ago(watch.lastCheckedAt, now)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">It said</dt>
              <dd data-testid="wait-last-value">
                {watch.lastValue ?? "—"} {watch.field === "stock" ? "in stock" : ""}
                {watch.lastMatch ? " (available now)" : ""}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-faint">Checks</dt>
              <dd>{watch.cadence === 60 ? "every minute" : `every ${Math.round(watch.cadence / 60)} minutes`}</dd>
            </div>
          </dl>
          {demo && watch.status === "active" ? (
            <div className="ws-panel flex flex-wrap items-center gap-3 p-4">
              <p className="min-w-0 flex-1 text-sm">
                This is a demo part
                <span className="block text-[12.5px] text-faint">Real stock rarely changes while you watch. Restock it and see what happens.</span>
              </p>
              <button type="button" className="ws-btn px-5 py-3" disabled={restock.busy || restock.done} onClick={() => void doRestock()}>
                {restock.busy ? "Restocking…" : "Restock it (demo)"}
              </button>
              {restock.text ? (
                <p role="status" className="basis-full text-sm text-dim">
                  {restock.text}
                </p>
              ) : null}
            </div>
          ) : null}
          <p className="text-[12.5px] text-faint">
            <Link href={`/app/watches/${watch.id}`} className="underline underline-offset-4">
              Pause or remove this wait
            </Link>
          </p>
        </section>
      ) : (
        <section data-testid="wait-alert" className="space-y-4">
          <div className="ws-panel space-y-1 border-good/35 p-5">
            <p className="text-[13px] font-medium text-good">It&apos;s here</p>
            <h1 className="text-xl font-semibold tracking-[-0.02em]">{title}</h1>
            <p className="pt-2 text-[52px] leading-none font-semibold tracking-[-0.04em]">{event?.observed}</p>
            <p className="text-[12.5px] text-faint">
              {unit} · {watch.provider.name}, {clock(event?.createdAt ?? null)}
            </p>
          </div>
          {at === "unknown" ? (
            <p role="alert" className="rounded-2xl border border-warn/25 bg-warn/[0.07] p-4 text-sm">
              We couldn&apos;t confirm the result. Don&apos;t retry; check with {watch.provider.name}.
            </p>
          ) : event && followup !== undefined ? (
            <WatchEventAct
              key={event.id}
              watch={watch}
              event={event}
              followup={followup}
              ask={ask}
              // One button only where everything is already known; other actions show their fields.
              simple={/^reserve/.test(watch.followupAction ?? "")}
              onGone={() => {
                setDismissed(event.id);
                setRestock({});
              }}
              onDone={(r) => {
                if (r.outcome === "confirmed") {
                  void countStep("confirm");
                  setReference(r.reference ?? "");
                  void load();
                }
              }}
            />
          ) : (
            <p role="status" className="text-sm text-dim">
              Getting {watch.provider.name}&apos;s action…
            </p>
          )}
        </section>
      )}
    </div>
  );
}
