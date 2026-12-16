"use client";
import ExampleFrame from "@/components/example/ExampleFrame";
import AnalyticsTiles from "@/components/site/AnalyticsTiles";
import CallsChart from "@/components/site/CallsChart";
import CallersTable from "@/components/site/CallersTable";
import { SectionHead } from "@/components/ui/Panel";

export default function ExampleOverview() {
  return (
    <ExampleFrame page="Overview">
      {(x) => (
        <div className="space-y-6">
          {x.description ? <p className="max-w-2xl text-sm text-dim">{x.description}</p> : null}
          <AnalyticsTiles a={x.analytics} base={null} />
          <CallsChart a={x.analytics} />
          <section>
            <SectionHead title="Who called" />
            <div className="u-pn u-pad">
              <CallersTable a={x.analytics} limit={5} />
            </div>
          </section>
        </div>
      )}
    </ExampleFrame>
  );
}
