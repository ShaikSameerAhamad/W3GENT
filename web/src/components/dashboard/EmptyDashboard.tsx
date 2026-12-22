"use client";
import Link from "next/link";
import { waitExamples } from "@/lib/app/wait.js";
import type { ExampleSite } from "@/lib/app/example.js";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { IconClock, IconSpark, IconPlus, IconArrowRight } from "@/components/shell/icons";

const PART = waitExamples({ shop: process.env.NEXT_PUBLIC_DEMO_SHOP, repair: process.env.NEXT_PUBLIC_DEMO_REPAIR }).find((x) => x.id === "part")!;

// What the example's public dashboard really says, in one line. Only parts it has.
export function exampleLine(x: ExampleSite): string {
  const parts: string[] = [];
  const watching = x.analytics?.waiting?.watching;
  if (typeof watching === "number") parts.push(`${watching} ${watching === 1 ? "person" : "people"} waiting`);
  const calls = x.analytics?.calls?.total;
  if (typeof calls === "number") parts.push(`${calls} ${calls === 1 ? "call" : "calls"} in ${x.analytics.days} days`);
  if (x.checks.length) parts.push(`${x.checks.filter((c) => c.status === "passed").length} of ${x.checks.length} checks pass`);
  return ["Read-only, real numbers", ...parts].join(" · ");
}

// A new workspace's Dashboard: three ways in, the shop's side, what W3GENT never does. Rendered at
// once from the workspace state; nothing appears and then disappears.
export default function EmptyDashboard({ example }: { example: ExampleSite | null | undefined }) {
  const starts = [
    { href: `/app/waits/new?pick=${PART.id}`, icon: <IconClock size={18} />, title: `Wait for a part`, sub: `${PART.title.replace(/ back in stock$/, "")} at ${PART.who}. W3GENT checks it every minute, even with this tab closed, and alerts you when it's in stock. To see an alert now, set it sold out and restock it as ${PART.who}'s shop owner (demo).`, time: "1 minute", primary: true },
    { href: "/app/tour", icon: <IconSpark size={18} />, title: "Take the guided tour", sub: "Fix a Zorvane 7A screen across two real shops: ask both, wait for the part, book the repair.", time: "5 minutes" },
    { href: "/app/add-site", icon: <IconPlus size={18} />, title: "Add a site you run", sub: "See who waits for your items, which sites call your actions and whether your files still pass.", time: "3 minutes" },
  ];
  return (
    <div data-testid="dashboard-empty">
      <PageHead title="Dashboard" meta="Agents that wait, check and act on real websites, and always ask you first. No account needed." />
      <SectionHead title="Start in one click" />
      <div className="u-pn u-rows">
        {starts.map((s) => (
          <Link key={s.href} href={s.href} className="u-r !py-4">
            <span className={`grid size-9 shrink-0 place-items-center rounded-lg border ${s.primary ? "border-ember/40 bg-ember/10 text-ember-ink" : "border-line2 bg-raised text-dim"}`}>{s.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="u-t">{s.title}</div>
              <div className="mt-0.5 text-[13px] text-faint">{s.sub}</div>
            </div>
            <div className="u-end">
              <span className="hidden text-xs text-faint tab:inline">{s.time}</span>
              {s.primary ? (
                <span className="u-b" data-v="primary" data-size="sm">
                  Start
                </span>
              ) : (
                <IconArrowRight size={15} className="text-faint" />
              )}
            </div>
          </Link>
        ))}
      </div>
      <div className={`mt-8 grid gap-7 ${example ? "desk:grid-cols-2" : ""}`}>
        {example ? (
          <div>
            <SectionHead title="See it from the shop's side" />
            <Link href="/app/example" className="u-pn u-r !py-4" data-testid="example-entry">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line2 bg-raised text-sm font-semibold text-dim" aria-hidden="true">
                {example.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="u-t">{example.name} owner view</div>
                <div className="u-sub">{exampleLine(example)}</div>
              </div>
              <IconArrowRight size={15} className="text-faint" />
            </Link>
          </div>
        ) : null}
        <div>
          <SectionHead title="W3GENT never" />
          <ul className="u-pn u-rows text-[13px]">
            {["Reserves, books or pays without your confirmation", "Sees what you type on a site's own page", "Stores your AI key on its server"].map((t) => (
              <li key={t} className="u-r !min-h-[42px] text-dim">
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-8">
        <SectionHead title="Since your last visit" />
        <p className="u-pn u-pad text-[13px] text-faint">Nothing yet. Alerts, receipts and changes to your sites will show up here.</p>
      </div>
    </div>
  );
}
