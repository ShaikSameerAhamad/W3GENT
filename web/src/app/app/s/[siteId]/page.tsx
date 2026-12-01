"use client";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import { NextMoveBanner, CallableActions, HealthSummaryCard, VerifyCard } from "@/components/site/OverviewParts";

// A site's Overview. For a site you verified: the one next move, what other sites can call, and
// its health. For a site you follow: how to verify it, then the same public facts.
export default function SiteOverview() {
  const { detail } = useSite();
  const site = detail && typeof detail === "object" ? detail.site : null;
  return (
    <div className="space-y-4">
      <SiteHeader title="Overview" help="your-site" />
      {!site ? (
        <div className="ws-panel p-5">
          <Skeleton lines={5} />
        </div>
      ) : site.verified ? (
        <>
          <NextMoveBanner />
          <div className="grid gap-4 desk:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <CallableActions />
            <HealthSummaryCard />
          </div>
        </>
      ) : (
        <>
          <VerifyCard />
          <div className="grid gap-4 desk:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <CallableActions />
            <HealthSummaryCard />
          </div>
        </>
      )}
    </div>
  );
}
