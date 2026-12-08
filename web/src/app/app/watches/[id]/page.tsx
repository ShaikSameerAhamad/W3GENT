"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import WatchCard from "@/components/app/WatchCard";
import { apiJson } from "@/components/app/reuse";
import { isShop, shopValue, when, type Watch, type WatchEvent } from "@/components/app/watch";

// One watch and its alerts: each alert links to its page, where W3GENT rechecks before offering anything.
export default function WatchPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ watch: Watch; events: WatchEvent[] } | "missing" | null>(null);
  const load = useCallback(async () => {
    const r = await apiJson(`/api/watches/${encodeURIComponent(id)}`);
    if (r.status === 404) return setData("missing");
    if (r.ok) setData({ watch: r.data!.watch as Watch, events: (r.data!.events as WatchEvent[]) ?? [] });
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  if (data === "missing") {
    return (
      <p className="text-sm">
        This watch isn&apos;t in this workspace. <Link href="/app/watches" className="underline">Back to Watches</Link>
      </p>
    );
  }
  if (!data) return <p className="text-sm text-muted">Loading…</p>;
  return (
    <div className="space-y-6">
      <Link href="/app/watches" className="text-sm text-muted underline-offset-4 hover:underline">
        ← Watches
      </Link>
      <WatchCard
        watch={data.watch}
        link={false}
        onChanged={() => {
          void apiJson(`/api/watches/${id}`).then((r) => (r.status === 404 ? router.push("/app/watches") : load()));
        }}
      />
      <section className="space-y-2 text-sm">
        <h2 className="font-semibold">Alerts</h2>
        {data.events.length ? (
          <ul className="space-y-2">
            {data.events.map((e) => (
              <li key={e.id} data-testid="watch-event" className="rounded-md border border-divider p-3">
                <Link href={`/app/watches/${data.watch.id}/event/${e.id}`} className="underline-offset-4 hover:underline">
                  {isShop(data.watch) ? `${data.watch.field === "in_stock" ? "It became" : "The price became"} ${shopValue(data.watch, e.observed)}` : `${data.watch.field} became ${e.observed}`} at {when(e.createdAt)}
                </Link>
                {e.seenAt ? <span className="ml-2 text-xs text-muted">seen</span> : <span className="ml-2 text-xs font-medium text-vermilion">new</span>}
                <span className="block text-xs text-muted">
                  {isShop(data.watch) ? null : (
                    <>
                      Provider&apos;s update time {when(e.sourceTime)}
                      {e.revision ? ` · revision ${e.revision}` : ""} ·{" "}
                    </>
                  )}
                  {e.pushedAt ? "notification sent" : "shown here (no notification yet)"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">
            {isShop(data.watch) ? `No alerts yet. You'll get one when it's ${data.watch.describe.condition}, once per change.` : `No alerts yet. You'll get one when ${data.watch.describe.condition} becomes true after being false.`}
          </p>
        )}
      </section>
    </div>
  );
}
