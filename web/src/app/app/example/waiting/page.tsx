"use client";
import ExampleFrame from "@/components/example/ExampleFrame";
import { DemandList } from "@/components/site/DemandPanel";
import { SectionHead } from "@/components/ui/Panel";

export default function ExampleWaiting() {
  return (
    <ExampleFrame page="Who's waiting">
      {(x) => {
        const w = x.analytics.waiting;
        return (
          <div className="space-y-6">
            <div className="grid gap-3 tab:grid-cols-2">
              {[
                ["Waiting now", w.watching],
                ["Started today", w.joinedToday],
              ].map(([k, v]) => (
                <div key={k} className="u-pn p-4">
                  <p className="text-xs text-faint">{k}</p>
                  <p className="u-num mt-1.5 text-2xl font-semibold">{v ?? "—"}</p>
                </div>
              ))}
            </div>
            <section>
              <SectionHead title="What they wait for" />
              <div className="u-pn u-pad">
                {w.rootOnly ? <p className="text-sm text-dim">Shown for sites at the root of their origin, because watch feeds are declared per origin.</p> : <DemandList items={w.items} hiddenItems={w.hiddenItems} />}
                <p className="mt-2 text-[11px] text-faint">Items with fewer than 3 watchers stay private.</p>
              </div>
            </section>
          </div>
        );
      }}
    </ExampleFrame>
  );
}
