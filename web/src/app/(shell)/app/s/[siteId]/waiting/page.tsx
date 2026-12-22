"use client";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import DemandPanel from "@/components/site/DemandPanel";
import { VerifyCard } from "@/components/site/OverviewParts";

// Who's waiting (owner design §7.2): per declared item, how many workspaces watch it, for a verified owner.
export default function WaitingPage() {
  const { id, detail } = useSite();
  const site = detail && typeof detail === "object" ? detail.site : null;
  return (
    <div className="space-y-4">
      <SiteHeader title="Who's waiting" help="whos-waiting" />
      {!site ? (
        <div className="ws-panel p-5">
          <Skeleton lines={4} />
        </div>
      ) : site.verified ? (
        <DemandPanel siteId={id} />
      ) : (
        <VerifyCard />
      )}
    </div>
  );
}
