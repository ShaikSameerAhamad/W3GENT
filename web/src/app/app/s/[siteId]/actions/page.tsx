"use client";
import { useCallback, useEffect, useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import CapabilityList from "@/components/app/CapabilityList";
import SiteSharesPanel from "@/components/app/SiteSharesPanel";
import { ShareCard } from "@/components/app/ShareComposer";
import { apiJson, type Share } from "@/components/app/reuse";

// Actions & kit: what this site lets other sites call, the share links and embeds made from them,
// and (for its verified owner) every share of the site, whoever made it. The kit arrives in O3.
export default function SiteActions() {
  const { detail, caps, ask, loadCaps } = useSite();
  const [shares, setShares] = useState<Share[] | null>(null);
  const loadShares = useCallback(async () => {
    const r = await apiJson("/api/shares");
    setShares(r.ok ? ((r.data?.shares as Share[]) ?? []) : []);
  }, []);
  useEffect(() => {
    void loadShares();
  }, [loadShares]);
  const site = detail && typeof detail === "object" ? detail.site : null;
  const capIds = new Set((caps ?? []).map((c) => c.id));
  const mine = (shares ?? []).filter((s) => capIds.has(s.capabilityId));

  return (
    <div className="space-y-4">
      <SiteHeader title="Actions & kit" help="reuse" intro="The actions this site's bridge shares, and what its owner allows to be reused. Reads show live data; writes always open the site's own window." />
      {!site || caps === null ? (
        <div className="ws-panel p-5">
          <Skeleton lines={4} />
        </div>
      ) : (
        <div>
          <CapabilityList
            site={site}
            caps={caps}
            ask={ask}
            onChanged={() => {
              void loadCaps();
              void loadShares();
            }}
          />
        </div>
      )}
      <section id="shares" className="ws-panel space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Your shares of this site</h2>
        {shares === null ? <Skeleton lines={2} /> : null}
        {shares && !mine.length ? <p className="text-sm text-dim">None yet. Share a read above as a link or an embed, and its opens show here.</p> : null}
        {mine.map((s) => (
          <ShareCard key={s.id} share={s} onChanged={() => void loadShares()} />
        ))}
      </section>
      {site?.verified ? <SiteSharesPanel siteId={site.id} /> : null}
    </div>
  );
}
