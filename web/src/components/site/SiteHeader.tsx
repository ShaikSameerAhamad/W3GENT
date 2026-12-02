"use client";
import { siteDisplayName } from "@/lib/app/site-name.js";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAsk } from "@/components/shell/AskPanel";
import { useSite } from "@/components/site/SiteProvider";
import { healthSummary } from "@/lib/app/site-health.js";
import HelpLink from "@/components/app/HelpLink";
import { IconSpark } from "@/components/shell/icons";

const PILL = {
  healthy: "border-good/25 bg-good/10 text-good",
  fix: "border-warn/25 bg-warn/10 text-warn",
  unchecked: "border-white/10 bg-white/[0.04] text-dim",
};

// A site page's header: its title, the site's address, its health at a glance and the Ask button.
// On phones a short tab row stands in for the sidebar's site group.
export default function SiteHeader({ title, help, intro }: { title: string; help: string; intro?: string }) {
  const ask = useAsk();
  const path = usePathname();
  const { id, detail, fileCheck } = useSite();
  const site = detail && typeof detail === "object" ? detail.site : null;
  const h = site ? healthSummary({ filesCheck: site.filesCheck }) : null;
  let host = "";
  try {
    host = site ? new URL(site.networkUrl).host + new URL(site.networkUrl).pathname.replace(/\/[^/]*$/, "") : "";
  } catch {}
  const tabs = [
    { href: `/app/s/${id}`, label: "Overview" },
    { href: `/app/s/${id}/waiting`, label: "Who's waiting" },
    { href: `/app/s/${id}/callers`, label: "Callers" },
    { href: `/app/s/${id}/actions`, label: "Actions & kit" },
    { href: `/app/s/${id}/health`, label: "Health" },
  ];
  return (
    <header className="mb-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-ink">
            {title} <HelpLink anchor={help} />
          </h1>
          <p className="truncate text-[13px] text-dim">{site ? `${siteDisplayName(site)} · ${host}` : " "}</p>
        </div>
        {h ? (
          <span data-testid="health-pill" className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium ${PILL[h.status]}`}>
            <span className="size-[7px] rounded-full bg-current" aria-hidden="true" />
            {fileCheck.busy && h.status === "unchecked" ? "Checking…" : h.label}
          </span>
        ) : null}
        <button type="button" onClick={() => ask.open()} className="ws-btn hidden tab:inline-flex">
          <IconSpark size={15} />
          Ask W3GENT
        </button>
      </div>
      {intro ? <p className="max-w-2xl px-1 text-sm text-dim">{intro}</p> : null}
      <nav aria-label="Site pages" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 tab:hidden">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined} className={`shrink-0 rounded-full px-3.5 py-2 text-sm ${path === t.href ? "bg-white/[0.08] text-ink" : "text-dim"}`}>
            {t.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
