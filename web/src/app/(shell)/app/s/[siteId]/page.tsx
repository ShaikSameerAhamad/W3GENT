"use client";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import { NextMoveBanner, CallableActions, HealthSummaryCard, VerifyCard } from "@/components/site/OverviewParts";
import SiteAnalytics from "@/components/site/SiteAnalytics";
import ChatSiteSwitch from "@/components/site/ChatSiteSwitch";

// A site's Overview. For a site you verified: the one next move, its analytics (O2) and its health.
// For a site you follow: how to verify it, then its public facts.
export default function SiteOverview() {
  const { id, detail } = useSite();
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
          <SiteAnalytics id={id} />
          <ChatSiteSwitch />
          <HealthSummaryCard />
        </>
      ) : (
        <>
          <VerifyCard />
          <ChatSiteSwitch />
          <div className="grid gap-4 desk:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <CallableActions />
            <HealthSummaryCard />
          </div>
        </>
      )}
    </div>
  );
}
