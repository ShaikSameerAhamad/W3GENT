"use client";
import { useCallback, useEffect, useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import CapabilityList from "@/components/app/CapabilityList";
import SiteSharesPanel from "@/components/app/SiteSharesPanel";
import { ShareCard } from "@/components/app/ShareComposer";
import KitPanel from "@/components/site/KitPanel";
import { apiJson, type Share } from "@/components/app/reuse";
import { sharesOfSite } from "@/lib/app/shares.js";

// Actions & kit: what this site lets other sites call, the share links and embeds made from them,
// the Export kit, and (for its verified owner) every share of the site, whoever made it.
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
  const mine = site ? sharesOfSite(shares ?? [], site) : [];

  return (
    <div className="space-y-4">
      <SiteHeader title="Actions & kit" help="reuse" intro="The actions this site's bridge shares, what its owner allows to be reused, and the kit made from them. Reads show live data; writes always open the site's own window." />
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
      {site && caps !== null ? <KitPanel site={site} caps={caps} /> : null}
      <section id="shares" className="ws-panel space-y-3 p-5">
        <h2 className="text-[15px] font-semibold">Your shares of this site</h2>
        {shares === null ? <Skeleton lines={2} /> : null}
        {shares && caps !== null && !mine.length ? <p className="text-sm text-dim">None yet. Share a read above as a link or an embed, and its opens show here.</p> : null}
        {mine.map((s) => (
          <ShareCard key={s.id} share={s} onChanged={() => void loadShares()} />
        ))}
      </section>
      {site?.verified ? <SiteSharesPanel siteId={site.id} /> : null}
    </div>
  );
}
