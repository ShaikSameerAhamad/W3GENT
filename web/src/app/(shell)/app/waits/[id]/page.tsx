"use client";
// One wait: where it stands (waiting live, the alert, done), every detail and control, and its alerts.
import Link from "next/link";
import { watchTitle } from "@/lib/app/wait-words.js";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Progress from "@/components/wait/Progress";
import WatchEventAct from "@/components/app/WatchEventAct";
import WatchCard from "@/components/app/WatchCard";
import { useConsent } from "@/components/app/useConsent";
import { apiJson, type Capability } from "@/components/app/reuse";
import { useChangeReview } from "@/components/app/ChangeReview";
import { prepareSite } from "@/components/wait/SentenceBuilder";
import { followupFor } from "@/lib/app/followup.js";
import { EXAMPLES, countStep, itemName, matchExample, stage } from "@/lib/app/wait.js";
import { ERROR_WORDS, isShop, shopValue, type Watch, type WatchEvent } from "@/components/app/watch";
import SiteIcon from "@/components/shell/SiteIcon";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { Button, ButtonLink } from "@/components/ui/Button";
import Status from "@/components/ui/Status";
import RelTime from "@/components/ui/RelTime";
import { Empty } from "@/components/ui/Empty";
import Skeleton from "@/components/app/Skeleton";

type Data = { watch: Watch; events: WatchEvent[] };
const POLL_MS = 8000;
const ago = (iso: string | null, now: number) => {
  if (!iso) return "not yet";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return "just now";
  return s < 90 ? `${s} seconds ago` : `${Math.round(s / 60)} minutes ago`;
};
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const what = (action: string | null) => (/^reserve/.test(action ?? "") ? "reservation" : /^book/.test(action ?? "") ? "booking" : "request");
const every = (s: number) => (s === 60 ? "checked every minute" : s === 3600 ? "checked every hour" : `checked every ${Math.round(s / 60)} minutes`);

export default function WaitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [data, setData] = useState<Data | "missing" | null>(null);
  const [followup, setFollowup] = useState<Capability | null | undefined>(undefined);
  const [reference, setReference] = useState<string | null>(null);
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

  const watch = data && data !== "missing" ? data.watch : null;
  const event = data && data !== "missing" ? data.events[0] : undefined;
  const staged = data && data !== "missing" ? stage(data.events) : null;
  const at = staged === "alert" && event?.id === dismissed ? "waiting" : staged;
  useEffect(() => {
    void load();
  }, [load]);
  // While waiting, the page changes by itself; no reload and no notification needed.
  useEffect(() => {
    if (at !== "waiting" || watch?.status !== "active") return;
    // A hidden tab asks for nothing; it catches up when it is looked at again.
    const t = setInterval(() => {
      if (!document.hidden) void load();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [at, load, watch?.status]);
  useEffect(() => {
    if (!watch || !event || told.current === event.id) return;
    told.current = event.id;
    void countStep("alert");
    if (!event.seenAt) void apiJson(`/api/watches/${watch.id}/events/${event.id}/seen`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    void apiJson("/api/capabilities").then((c) => setFollowup(followupFor(watch, c.data?.capabilities as Capability[] | undefined)));
  }, [watch, event]);

  if (data === "missing") {
    return (
      <Empty
        action={
          <ButtonLink href="/app/waits/new" size="sm" variant="primary">
            New wait
          </ButtonLink>
        }
      >
        This wait isn&apos;t in this browser. Waits belong to the browser that started them.
      </Empty>
    );
  }
  if (!data || !watch) {
    return unreadable ? (
      <div role="alert" className="u-pn u-err u-empty flex flex-wrap items-center gap-3" data-testid="load-error">
        <span className="flex-1">Couldn&apos;t reach this wait just now. It is still running on W3GENT&apos;s server.</span>
        <Button size="sm" onClick={() => void load()}>
          Retry
        </Button>
      </div>
    ) : (
      <div>
        <Skeleton shape="lines" count={2} />
        <Skeleton shape="rows" count={3} className="mt-6" />
      </div>
    );
  }

  const shop = isShop(watch);
  const example = matchExample(watch, EXAMPLES);
  const named = Boolean(example?.item) && itemName(watch.itemValue) !== watch.itemValue;
  const title = example ? example.title : watchTitle(watch);
  const done = at === "done" || reference !== null;
  const finished = data.events.find((e) => e.latestAttempt?.status === "confirmed");
  const confirmed = reference || finished?.latestAttempt?.providerReference || null;
  const unit = watch.field === "stock" ? "in stock" : watch.field === "days_to_next_slot" ? "days to the next slot" : watch.field.replace(/_/g, " ");
  const troubled = watch.stale || watch.failures > 0;
  const value = (v: number | null) => (shop ? shopValue(watch, v) : (v ?? "—"));

  return (
    <div>
      {dialog}
      {changeDialog}
      <PageHead
        title={
          <span className="flex items-center gap-3">
            {watch.siteId ? <SiteIcon id={watch.siteId} name={watch.provider.name} /> : null}
            <span>{title}</span>
          </span>
        }
        meta={`${watch.provider.name} · ${every(watch.cadence)}`}
      />
      <p aria-live="polite" className="sr-only">
        {done ? "Done." : at === "alert" ? "It's here. You can confirm now." : ""}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 desk:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-8">
          <Progress at={done ? 3 : at === "waiting" ? 0 : 1} />
          {done ? (
            <section data-testid="wait-done" className="u-pn space-y-4 p-5">
              <Status tone="ok">Done</Status>
              <h2 className="text-xl font-semibold">We did the waiting.</h2>
              <p className="text-sm text-dim">
                {watch.provider.name} has your {what(watch.followupAction)}.
              </p>
              <dl className="divide-y divide-line text-sm">
                {[
                  [`${watch.provider.name}'s reference`, confirmed ?? "—"],
                  ["Started waiting", clock(watch.createdAt)],
                  ["It became available", clock(event?.createdAt ?? null)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2">
                    <dt className="text-faint">{k}</dt>
                    <dd className="text-right break-all">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href="/app/receipts" variant="primary">
                  See your receipt
                </ButtonLink>
                <ButtonLink href="/app/waits/new">Wait for something else</ButtonLink>
              </div>
              {example?.id === "part" ? (
                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <p className="min-w-0 flex-1 text-sm">
                    Need it fitted too? <span className="block text-[12.5px] text-faint">{EXAMPLES[1].who} repairs the same phones.</span>
                  </p>
                  <a href={EXAMPLES[1].provider} target="_blank" rel="noopener" className="u-b">
                    Book at {EXAMPLES[1].who}
                  </a>
                </div>
              ) : null}
            </section>
          ) : at === "waiting" ? (
            <section data-testid="wait-waiting" className="u-pn space-y-4 p-5">
              <p className="flex items-center gap-2 text-[13px] font-medium text-good">
                <span className={`size-2 rounded-full ${watch.status === "active" ? "bg-good motion-safe:animate-pulse" : "bg-faint"}`} aria-hidden="true" />
                {watch.status === "active" ? "Waiting for you" : watch.status === "paused" ? "Paused" : "Stopped: the site no longer shares this"}
              </p>
              <p className="text-sm text-dim">
                {named ? itemName(watch.itemValue) + " from " : ""}
                {watch.provider.name}. You can close this tab.
              </p>
              {troubled ? (
                <p role="alert" className="rounded-lg border border-warn/25 bg-warn/[0.07] p-3 text-sm">
                  <b>Couldn&apos;t check just now</b> ({ERROR_WORDS[watch.lastError ?? ""] ?? "the site didn't answer"}). Last good value: {value(watch.lastValue)}, {ago(watch.lastOkAt, now)}. W3GENT keeps trying.
                </p>
              ) : null}
              <dl className="divide-y divide-line border-t border-line text-sm">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-faint">Last check</dt>
                  <dd data-testid="wait-last-check">{ago(watch.lastCheckedAt, now)}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-faint">It said</dt>
                  <dd data-testid="wait-last-value" className="u-num">
                    {value(watch.lastValue)} {watch.field === "stock" ? "in stock" : ""}
                    {watch.lastMatch ? " (available now)" : ""}
                  </dd>
                </div>
              </dl>
            </section>
          ) : (
            <section data-testid="wait-alert" className="space-y-4">
              <div className="u-callout space-y-1 p-5">
                <Status tone="need">Needs you</Status>
                <div className="flex items-baseline gap-3 pt-2">
                  <span className="u-num text-[40px] leading-[44px] font-semibold">{shop ? shopValue(watch, event?.observed ?? null) : event?.observed}</span>
                  <span className="text-dim">
                    {shop ? "" : unit} at {watch.provider.name}
                  </span>
                </div>
                <p className="text-[12.5px] text-faint">Alert at {clock(event?.createdAt ?? null)}</p>
              </div>
              {at === "unknown" ? (
                <p role="alert" className="rounded-lg border border-warn/25 bg-warn/[0.07] p-4 text-sm">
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
                  onGone={() => setDismissed(event.id)}
                  onPrepare={async () => {
                    const got = await prepareSite(watch.provider.origin, ask, review);
                    if ("problem" in got) return got.problem;
                    const c = await apiJson("/api/capabilities");
                    setFollowup(followupFor(watch, c.data?.capabilities as Capability[] | undefined));
                    return null;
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

          <section>
            <SectionHead title="Alerts" count={data.events.length || undefined} />
            {data.events.length ? (
              <ul className="u-pn u-rows">
                {data.events.map((e) => (
                  <li key={e.id} data-testid="watch-event">
                    <Link href={`/app/waits/${watch.id}/alert/${e.id}`} className="u-r flex-wrap">
                      <div className="min-w-0 flex-1 basis-48">
                        <div className={`truncate ${e.seenAt ? "font-medium" : "font-semibold"}`}>{shop ? `${watch.field === "in_stock" ? "It became" : "The price became"} ${shopValue(watch, e.observed)}` : `${watch.field.replace(/_/g, " ")} became ${e.observed}`}</div>
                        <div className="u-sub truncate">
                          {shop ? null : (
                            <>
                              Site updated <RelTime at={e.sourceTime} />
                              {e.revision ? ` · revision ${e.revision}` : ""} ·{" "}
                            </>
                          )}
                          {e.pushedAt ? "notification sent" : "shown here (no notification yet)"}
                          {e.latestAttempt?.status === "confirmed" ? ` · confirmed ${e.latestAttempt.providerReference ?? ""}` : ""}
                        </div>
                      </div>
                      <div className="u-end">
                        {e.seenAt ? null : <Status tone="need">New</Status>}
                        <RelTime at={e.createdAt} className="text-faint" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="u-pn u-pad text-[13px] text-faint">{shop ? `No alerts yet. You'll get one when it's ${watch.describe.condition}, once per change.` : `No alerts yet. You'll get one when ${watch.describe.condition} becomes true after being false.`}</p>
            )}
          </section>
        </div>
        <aside>
          <SectionHead title="Details" />
          <WatchCard
            watch={watch}
            link={false}
            onChanged={() => {
              void apiJson(`/api/watches/${watch.id}`).then((r) => (r.status === 404 ? router.push("/app/waits") : load()));
            }}
          />
          {watch.drift ? (
            <p className="mt-3 text-xs text-faint">
              {watch.provider.name}&apos;s files were recorded when you started (<span className="u-mono">{watch.drift.declarationHash.slice(0, 12)}</span>, <RelTime at={watch.drift.savedAt} />
              ). Before any action, W3GENT checks they haven&apos;t changed.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
