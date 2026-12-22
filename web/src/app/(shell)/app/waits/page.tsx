"use client";
// Waits: every wait in this browser's workspace, running, paused or stopped by its site.
import Link from "next/link";
import { watchTitle } from "@/lib/app/wait-words.js";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiJson } from "@/components/app/reuse";
import { CADENCE_WORDS, isShop, shopValue, type Watch } from "@/components/app/watch";
import SiteIcon from "@/components/shell/SiteIcon";
import { IconPlus } from "@/components/shell/icons";
import { PageHead } from "@/components/ui/Panel";
import { ButtonLink } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import Status from "@/components/ui/Status";
import RelTime from "@/components/ui/RelTime";
import { Empty, LoadError } from "@/components/ui/Empty";
import Skeleton from "@/components/app/Skeleton";

type Tab = "running" | "paused" | "stopped";
const TAB_OF: Record<Watch["status"], Tab> = { active: "running", paused: "paused", withdrawn: "stopped" };

const lastValue = (w: Watch) => (w.lastValue === null ? "—" : isShop(w) ? shopValue(w, w.lastValue) : `${w.lastValue} ${w.field.replace(/_/g, " ")}`);
function state(w: Watch): { tone: "need" | "warn" | "wait" | "idle"; word: string } {
  if (w.status === "paused") return { tone: "idle", word: "Paused" };
  if (w.status === "withdrawn") return { tone: "idle", word: isShop(w) ? "The shop opted out" : "No longer shared" };
  if (w.stale || w.failures > 0) return { tone: "warn", word: "Can't check" };
  return w.lastMatch ? { tone: "need", word: "True now" } : { tone: "wait", word: "Waiting" };
}

function Waits() {
  const router = useRouter();
  const params = useSearchParams();
  const [watches, setWatches] = useState<Watch[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("running");
  const capability = params.get("capability");
  // An old "watch this feed" link opens New wait on that feed.
  useEffect(() => {
    if (capability) router.replace(`/app/waits/new?capability=${encodeURIComponent(capability)}`);
  }, [capability, router]);

  const load = useCallback(async () => {
    setFailed(false);
    const r = await apiJson("/api/watches");
    if (!r.ok) return setFailed(true);
    setWatches((r.data?.watches as Watch[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const count = (t: Tab) => (watches ?? []).filter((w) => TAB_OF[w.status] === t).length;
  const shown = (watches ?? []).filter((w) => TAB_OF[w.status] === tab);

  return (
    <div>
      <PageHead title="Waits" meta="Each one is checked by W3GENT's server and alerts you once">
        <ButtonLink href="/app/waits/new" variant="primary">
          <IconPlus size={15} />
          New wait
        </ButtonLink>
      </PageHead>
      {failed ? (
        <LoadError what="your waits" onRetry={() => void load()} />
      ) : watches === null ? (
        <Skeleton shape="rows" count={4} />
      ) : !watches.length ? (
        <Empty
          action={
            <ButtonLink href="/app/waits/new" size="sm" variant="primary">
              New wait
            </ButtonLink>
          }
        >
          No waits yet. Pick something to wait for, and W3GENT checks it for you, even with this tab closed.
        </Empty>
      ) : (
        <Tabs
          label="Waits"
          value={tab}
          onChange={(k) => setTab(k as Tab)}
          items={[
            { key: "running", label: "Running", count: count("running") || "" },
            { key: "paused", label: "Paused", count: count("paused") || "" },
            { key: "stopped", label: "Stopped", count: count("stopped") || "" },
          ]}
        >
          {shown.length ? (
            <ul className="u-pn u-rows">
              {shown.map((w) => {
                const s = state(w);
                const partner = w.pairId ? watches.find((x) => x.pairId === w.pairId && x.id !== w.id) : undefined;
                return (
                  <li key={w.id}>
                    <Link href={`/app/waits/${w.id}`} data-testid="wait-row" className="u-r flex-wrap">
                      {w.siteId ? <SiteIcon id={w.siteId} name={w.provider.name} /> : null}
                      <div className="min-w-0 flex-1 basis-48">
                        <div className="u-t truncate">{watchTitle(w)}</div>
                        <div className="u-sub truncate">
                          {w.provider.name}
                          {partner ? ` · together with ${partner.provider.name}` : ""}
                          {w.requestedBy ? ` · started from ${w.requestedBy}` : ""}
                        </div>
                      </div>
                      <div className="u-end">
                        <span className="u-num hidden tab:inline" data-testid="wait-row-value">
                          {lastValue(w)}
                        </span>
                        <span className="hidden text-faint desk:inline">{w.lastCheckedAt ? <RelTime at={w.lastCheckedAt} /> : (CADENCE_WORDS[w.cadence] ?? "")}</span>
                        <Status tone={s.tone}>{s.word}</Status>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="u-pn u-pad text-[13px] text-faint">Nothing here.</p>
          )}
        </Tabs>
      )}
      <p className="mt-3 text-xs text-faint">Sites with W3GENT files are checked as often as they allow; WooCommerce products every 15 minutes or hourly.</p>
    </div>
  );
}

export default function WaitsPage() {
  return (
    <Suspense fallback={<Skeleton shape="rows" count={4} />}>
      <Waits />
    </Suspense>
  );
}
