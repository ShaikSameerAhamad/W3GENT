"use client";
import { useSite } from "@/components/site/SiteProvider";
import SiteHeader from "@/components/site/SiteHeader";
import Skeleton from "@/components/app/Skeleton";
import CallersTable from "@/components/site/CallersTable";
import { VerifyCard } from "@/components/site/OverviewParts";
import { useAnalytics } from "@/components/site/useAnalytics";

const dayWord = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function Callers({ id }: { id: string }) {
  const { data, error } = useAnalytics(id, 30);
  if (error) return <p role="alert" className="ws-panel p-5 text-sm text-warn">{error}</p>;
  if (!data) return <div className="ws-panel p-5"><Skeleton lines={5} /></div>;
  return (
    <section className="ws-panel p-5">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
        <h2 className="flex-1 text-[15px] font-semibold">Who called · 30 days</h2>
        {data.countingSince ? <p className="text-xs text-faint">Counting since {dayWord(data.countingSince)}</p> : null}
      </div>
      {data.calls.hook?.droppedToday ? <p role="status" className="mb-3 text-[13px] text-warn">Some calls weren&apos;t counted today</p> : null}
      <CallersTable a={data} base={`/app/s/${id}`} />
    </section>
  );
}

// Callers (owner design §7.3): which sites ran this site's actions, from daily totals.
export default function CallersPage() {
  const { id, detail } = useSite();
  const site = detail && typeof detail === "object" ? detail.site : null;
  return (
    <div className="space-y-4">
      <SiteHeader title="Callers" help="callers" />
      {!site ? <div className="ws-panel p-5"><Skeleton lines={4} /></div> : site.verified ? <Callers id={id} /> : <VerifyCard />}
    </div>
  );
}
