"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import MySites, { type Shown } from "@/components/shell/MySites";
import { IconOverview, IconLayers, IconHeart, IconCompass, IconHelp, IconCog, IconColumns, IconUsers, IconSignal, IconInbox, IconReceipt, IconClock, IconSpark, IconGrid, IconPlus } from "@/components/shell/icons";

export type NavItem = { href: string; label: string; icon: ReactNode; active: boolean; badge?: number };

export function NavLink({ item, sub }: { item: NavItem; sub?: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={item.active ? "page" : undefined}
      aria-label={item.badge ? `${item.label}, ${item.badge} new` : item.label}
      title={item.label}
      className={`relative flex items-center justify-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium transition-colors full:justify-start ${sub ? "h-[30px]" : "h-8"} ${
        item.active ? "bg-raised text-ink" : "text-dim hover:bg-white/[0.025] hover:text-ink"
      }`}
    >
      <span className="shrink-0">{item.icon}</span>
      <span className="hidden flex-1 truncate full:block">{item.label}</span>
      {item.badge ? (
        <>
          <span data-testid="nav-unread" className="hidden text-[11.5px] font-semibold text-ember-ink full:inline">
            {item.badge}
          </span>
          <span className="absolute top-1.5 right-1.5 size-[6px] rounded-full bg-ember full:hidden" aria-hidden="true" />
        </>
      ) : null}
    </Link>
  );
}

const group = (label: string) => <p className="hidden px-2.5 pt-5 pb-1.5 text-xs font-medium text-faint full:block">{label}</p>;

// The pages of the site shown under My sites. A followed site is a public view: no Actions & kit,
// and a way to verify instead. The example shows only what its public dashboard publishes.
export function sitePages(shown: Shown, path: string): NavItem[] {
  const i = 16;
  if (shown.kind === "example")
    return [
      { href: "/app/example", label: "Overview", icon: <IconOverview size={i} />, active: path === "/app/example" },
      { href: "/app/example/waiting", label: "Who's waiting", icon: <IconUsers size={i} />, active: path === "/app/example/waiting" },
      { href: "/app/example/health", label: "Health", icon: <IconHeart size={i} />, active: path === "/app/example/health" },
    ];
  if (shown.kind !== "site") return [];
  const base = `/app/s/${shown.site.id}`;
  const all: NavItem[] = [
    { href: base, label: "Overview", icon: <IconOverview size={i} />, active: path === base },
    { href: base + "/waiting", label: "Who's waiting", icon: <IconUsers size={i} />, active: path === base + "/waiting" },
    { href: base + "/callers", label: "Callers", icon: <IconSignal size={i} />, active: path === base + "/callers" },
    { href: base + "/actions", label: "Actions & kit", icon: <IconLayers size={i} />, active: path === base + "/actions" },
    { href: base + "/health", label: "Health", icon: <IconHeart size={i} />, active: path === base + "/health" },
  ];
  return all;
}

export function mainItems(path: string, unread: number) {
  const on = (...p: string[]) => p.some((x) => path === x || path.startsWith(x + "/"));
  return {
    dashboard: { href: "/app", label: "Dashboard", icon: <IconGrid size={16} />, active: path === "/app" || path === "/app/overview" },
    inbox: { href: "/app/inbox", label: "Inbox", icon: <IconInbox size={16} />, active: on("/app/inbox"), badge: unread || undefined },
    waits: { href: "/app/waits", label: "Waits", icon: <IconClock size={16} />, active: on("/app/waits", "/app/wait", "/app/watches") },
    receipts: { href: "/app/receipts", label: "Receipts", icon: <IconReceipt size={16} />, active: on("/app/receipts") },
    discover: { href: "/app/discover", label: "Discover", icon: <IconCompass size={16} />, active: on("/app/discover") },
    compare: { href: "/app/compare", label: "Compare", icon: <IconColumns size={16} />, active: on("/app/compare") },
    tour: { href: "/app/tour", label: "Guided tour", icon: <IconSpark size={16} />, active: on("/app/tour", "/app/trip") },
    docs: { href: "/app/docs", label: "Help & docs", icon: <IconHelp size={16} />, active: on("/app/docs") },
    settings: { href: "/app/settings", label: "Settings", icon: <IconCog size={16} />, active: on("/app/settings") },
  } satisfies Record<string, NavItem>;
}

// The sidebar: the same on every page. Logo, your pages, Explore, My sites with the shown site's
// pages indented under the switcher, then Help & docs and Settings.
export default function Sidebar({ path, unread, shown }: { path: string; unread: number; shown: Shown }) {
  const m = mainItems(path, unread);
  const pages = sitePages(shown, path);
  return (
    <aside aria-label="W3GENT" className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col border-r border-line bg-side tab:flex full:w-[244px]">
      <Link href="/app" className="flex h-[52px] shrink-0 items-center justify-center border-b border-line">
        <img src="/brand/horizontal-colour-on-dark.svg" alt="W3GENT" className="hidden h-[22px] w-auto full:block" />
        <img src="/brand/icon-colour-on-dark.svg" alt="W3GENT" className="h-5 w-auto full:hidden" />
      </Link>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pt-3 pb-2 full:px-3">
        <NavLink item={m.dashboard} />
        <NavLink item={m.inbox} />
        <NavLink item={m.waits} />
        <NavLink item={m.receipts} />
        {group("Explore")}
        <NavLink item={m.discover} />
        <NavLink item={m.compare} />
        <NavLink item={m.tour} />
        {group("My sites")}
        <div className="mt-1 hidden tab:block">
          <MySites shown={shown} />
        </div>
        {pages.length ? (
          <div className="mt-1.5 flex flex-col gap-0.5 full:ml-[21px] full:border-l full:border-line full:pl-2">
            {pages.map((p) => (
              <NavLink key={p.href} item={p} sub />
            ))}
            {shown.kind === "site" && !shown.site.verified ? (
              <Link href={`/app/s/${shown.site.id}/health#verify`} className="hidden h-[30px] items-center px-2.5 text-[12.5px] text-ember-ink hover:underline full:flex">
                Verify you run it
              </Link>
            ) : null}
          </div>
        ) : shown.kind === "loading" ? null : (
          <Link href="/app/add-site" className="mt-1.5 hidden h-8 items-center gap-2 rounded-md px-2.5 text-[13px] text-ember-ink hover:bg-white/[0.025] full:flex">
            <IconPlus size={14} />
            Add your site
          </Link>
        )}
      </nav>
      <div className="flex flex-col gap-0.5 border-t border-line px-2.5 pt-2 pb-3 full:px-3">
        <NavLink item={m.docs} />
        <NavLink item={m.settings} />
        <Link href="/about" className="hidden h-7 items-center px-2.5 text-[12px] text-faint hover:text-ink hover:underline full:flex">
          About W3GENT
        </Link>
      </div>
    </aside>
  );
}
