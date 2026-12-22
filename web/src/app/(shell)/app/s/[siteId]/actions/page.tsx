"use client";
import { useCallback, useEffect, useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import CapabilityList from "@/components/app/CapabilityList";
import SiteSharesPanel from "@/components/app/SiteSharesPanel";
import { ShareCard } from "@/components/app/ShareComposer";
import WidgetMaker from "@/components/app/WidgetMaker";
import WidgetCard from "@/components/app/WidgetCard";
import KitPanel from "@/components/site/KitPanel";
import { apiJson, type Share, type Widget } from "@/components/app/reuse";
import { sharesOfSite } from "@/lib/app/shares.js";

// Share & reuse: first, live widgets anyone can make in plain words (this site's live info on any
// page, with booking and alerts where the site allows them). Then, for developers: the actions the
// site's bridge shares, the reuse declaration, single-action shares, the kit, and (for its verified
// owner) every share of the site.
export default function SiteActions() {
  const { detail, caps, ask, loadCaps, workspaceSites } = useSite();
  const [shares, setShares] = useState<Share[] | null>(null);
  const [widgets, setWidgets] = useState<Widget[] | null>(null);
  // Links to the kit or the shares (#kit, #shares) open the developer section.
  const [devOpen, setDevOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      if (["#kit", "#shares", "#developers"].includes(window.location.hash)) setDevOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  const loadShares = useCallback(async () => {
    const r = await apiJson("/api/shares");
    setShares(r.ok ? ((r.data?.shares as Share[]) ?? []) : []);
  }, []);
  const loadWidgets = useCallback(async () => {
    const r = await apiJson("/api/widgets");
    setWidgets(r.ok ? ((r.data?.widgets as Widget[]) ?? []) : []);
  }, []);
  useEffect(() => {
    void loadShares();
    void loadWidgets();
  }, [loadShares, loadWidgets]);
  const site = detail && typeof detail === "object" ? detail.site : null;
  const mine = site ? sharesOfSite(shares ?? [], site) : [];
  const siteWidgets = site ? (widgets ?? []).filter((w) => w.parts.some((p) => p.provider.origin === site.origin)) : [];

  return (
    <div className="space-y-4">
      <SiteHeader title="Share & reuse" help="reuse" intro="Show this site's live info on any page, with booking and alerts where the site allows them. Bookings always happen in the site's own window." />
      {!site || caps === null ? (
        <div className="ws-panel p-5">
          <Skeleton lines={4} />
        </div>
      ) : (
        <WidgetMaker
          site={site}
          caps={caps}
          ask={ask}
          loadCaps={loadCaps}
          sites={workspaceSites}
          onPublished={() => {
            void loadWidgets();
            void loadShares();
          }}
        />
      )}
      {site ? (
        <section className="ws-panel space-y-3 p-5" data-testid="your-widgets">
          <h2 className="text-[15px] font-semibold">Your widgets</h2>
          {widgets === null ? <Skeleton lines={2} /> : null}
          {widgets && !siteWidgets.length ? <p className="text-sm text-dim">None yet. Publish one above and it shows here, with how often it&apos;s opened.</p> : null}
          {siteWidgets.map((w) => (
            <WidgetCard
              key={w.id}
              widget={w}
              onChanged={() => {
                void loadWidgets();
                void loadShares();
              }}
            />
          ))}
        </section>
      ) : null}
      <details id="developers" className="ws-panel p-5" data-testid="for-developers" open={devOpen} onToggle={(e) => setDevOpen((e.currentTarget as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-[15px] font-semibold">For developers</summary>
        <div className="mt-4 space-y-4">
          <p className="text-sm text-dim">The actions this site&apos;s bridge shares, what its own reuse file allows, single-action share links, and the kit made from them.</p>
          {site && caps !== null ? (
            <CapabilityList
              site={site}
              caps={caps}
              ask={ask}
              onChanged={() => {
                void loadCaps();
                void loadShares();
              }}
            />
          ) : null}
          {site && caps !== null ? <KitPanel site={site} caps={caps} /> : null}
          <section id="shares" className="space-y-3">
            <h2 className="text-[15px] font-semibold">Your shares of this site</h2>
            {shares === null ? <Skeleton lines={2} /> : null}
            {shares && caps !== null && !mine.length ? <p className="text-sm text-dim">None yet. Share one action above as a link or an embed, and its opens show here.</p> : null}
            {mine.map((s) => (
              <ShareCard key={s.id} share={s} onChanged={() => void loadShares()} />
            ))}
          </section>
          {site?.verified ? <SiteSharesPanel siteId={site.id} /> : null}
        </div>
      </details>
    </div>
  );
}
