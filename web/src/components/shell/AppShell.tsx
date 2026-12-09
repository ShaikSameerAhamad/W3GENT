"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SitesContext, useSitesState } from "@/components/shell/useSites";
import { AskProvider, useAsk } from "@/components/shell/AskPanel";
import CommandPalette from "@/components/shell/CommandPalette";
import SiteSwitcher from "@/components/shell/SiteSwitcher";
import AgentFiles from "@/components/shell/AgentFiles";
import Tutorial from "@/components/shell/Tutorial";
import { IconOverview, IconLayers, IconHeart, IconEye, IconCompass, IconHelp, IconSliders, IconSearch, IconSpark, IconMenu, IconColumns, IconUsers, IconSignal, IconInbox, IconReceipt, IconClock, IconBell } from "@/components/shell/icons";

type Item = { href: string; label: string; icon: React.ReactNode; active: boolean; badge?: number };
const SITE_PATH = /^\/app\/s\/(site_[0-9a-f]{12})(?:\/|$)/;

function NavLink({ item }: { item: Item }) {
  return (
    <Link
      href={item.href}
      aria-current={item.active ? "page" : undefined}
      aria-label={item.badge ? `${item.label}, ${item.badge} new` : item.label}
      title={item.label}
      className={`relative flex items-center justify-center gap-3 rounded-[11px] px-2.5 py-2.5 text-sm outline-none transition-colors full:justify-start full:py-2 ${
        item.active ? "bg-white/[0.07] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.06)]" : "text-dim hover:bg-white/[0.04] hover:text-ink"
      }`}
    >
      <span className="shrink-0">{item.icon}</span>
      <span className="hidden flex-1 truncate full:block">{item.label}</span>
      {item.badge ? (
        <>
          <span data-testid="nav-unread" className="hidden rounded-full bg-ember px-1.5 text-[11px] font-semibold text-[#1a0d07] full:inline">
            {item.badge}
          </span>
          <span className="absolute top-2 right-2 size-[7px] rounded-full bg-ember full:hidden" aria-hidden="true" />
        </>
      ) : null}
    </Link>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/app";
  const sites = useSitesState();
  const ask = useAsk();
  const [paletteSignal, setPaletteSignal] = useState(0);
  const [more, setMore] = useState(false);
  const [unread, setUnread] = useState(0);
  const [isMac, setIsMac] = useState(false);
  // "auto" follows the window width until the person picks; the pick is kept in this browser.
  const [side, setSide] = useState<"auto" | "open" | "closed">("auto");
  const [roomy, setRoomy] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const moreSheet = useRef<HTMLDivElement>(null);

  const pathSite = path.match(SITE_PATH)?.[1] ?? null;
  const known = (id: string | null) => Boolean(id && (sites.sites ?? []).some((s) => s.id === id));
  const siteId = pathSite ?? (known(sites.lastSiteId) ? sites.lastSiteId : null);
  const site = (sites.sites ?? []).find((s) => s.id === siteId) ?? null;

  useEffect(() => {
    if (pathSite && known(pathSite) && sites.lastSiteId !== pathSite) sites.setLastSite(pathSite);
  });
  useEffect(() => {
    try {
      const saved = localStorage.getItem("w3gent-sidebar");
      if (saved === "open" || saved === "closed") setSide(saved);
    } catch {}
    const media = window.matchMedia("(min-width: 1180px)");
    const onChange = () => setRoomy(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  useEffect(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  // The More sheet: focus moves in when it opens, Esc closes it, and focus goes back to More.
  useEffect(() => {
    if (!more) return;
    moreSheet.current?.querySelector<HTMLElement>("a,button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMore(false);
        moreButton.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [more]);
  // Watch alerts not seen yet (in-app notifications always work, push or not). The badge reads the
  // watches route's count, the same number the Inbox shows, so opening a page isn't an Inbox visit.
  useEffect(() => {
    fetch("/api/watches", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUnread(Number(d?.unread ?? 0)))
      .catch(() => null);
    setMore(false);
  }, [path]);

  const base = siteId ? `/app/s/${siteId}` : null;
  // A visitor with no site has nothing to switch between: the waiting pages show the brand instead.
  const visitor = !siteId && (path.startsWith("/app/wait") || path === "/app");
  const expanded = side === "open" || (side === "auto" && roomy);
  const toggleSide = () => {
    const next = expanded ? "closed" : "open";
    setSide(next);
    try {
      localStorage.setItem("w3gent-sidebar", next);
    } catch {}
  };
  const siteItems: Item[] = base
    ? [
        { href: base, label: "Overview", icon: <IconOverview />, active: path === base },
        { href: base + "/waiting", label: "Who's waiting", icon: <IconUsers />, active: path === base + "/waiting" },
        { href: base + "/callers", label: "Callers", icon: <IconSignal />, active: path === base + "/callers" },
        { href: base + "/actions", label: "Actions & kit", icon: <IconLayers />, active: path === base + "/actions" },
        { href: base + "/health", label: "Health", icon: <IconHeart />, active: path === base + "/health" },
      ]
    : [];
  const dashboard: Item = { href: "/app/overview", label: "Dashboard", icon: <IconOverview />, active: path.startsWith("/app/overview") };
  const inbox: Item = { href: "/app/inbox", label: "Inbox", icon: <IconInbox />, active: path.startsWith("/app/inbox"), badge: unread || undefined };
  const wait: Item = { href: "/app/wait", label: "Wait", icon: <IconClock />, active: path.startsWith("/app/wait") || path === "/app" };
  const watches: Item = { href: "/app/watches", label: "Watches", icon: <IconEye />, active: path.startsWith("/app/watches") };
  const receipts: Item = { href: "/app/receipts", label: "Receipts", icon: <IconReceipt />, active: path.startsWith("/app/receipts") };
  const discover: Item = { href: "/app/discover", label: "Discover", icon: <IconCompass />, active: path.startsWith("/app/discover") };
  const compare: Item = { href: "/app/compare", label: "Compare", icon: <IconColumns />, active: path.startsWith("/app/compare") };
  const trip: Item = { href: "/app/trip", label: "Full trip", icon: <IconSpark size={18} />, active: path.startsWith("/app/trip") };
  const docs: Item = { href: "/app/docs", label: "Help & docs", icon: <IconHelp />, active: path.startsWith("/app/docs") };
  const settings: Item = { href: "/app/settings", label: "Settings", icon: <IconSliders />, active: path.startsWith("/app/settings") };
  const group = (label: string) => <p className="hidden px-2.5 pt-4 pb-1 text-xs text-faint full:block">{label}</p>;
  const shortcut = isMac ? "⌘K" : "Ctrl K";

  return (
    <SitesContext.Provider value={sites}>
      <div
        data-side={side}
        className="min-h-dvh bg-page font-ui text-ink [background-image:radial-gradient(900px_500px_at_80%_-10%,rgba(232,89,44,.08),transparent_60%)]"
        // Older components (trust card, listing, capabilities) use the landing tokens; inside the
        // workspace those tokens take the workspace's surfaces so every page reads as one product.
        style={{ "--color-surface": "#13161c", "--color-divider": "rgba(255,255,255,.08)", "--color-charcoal": "#0b0d11", "--color-muted": "#9aa0aa", "--color-ivory": "#f4efe6" } as React.CSSProperties}
      >
        <header data-app-header className="sticky top-0 z-[35] flex h-16 items-center gap-2 border-b border-line bg-[#0d1014] pr-3 tab:gap-2.5 tab:pr-4">
          {/* The corner where header and sidebar meet: as wide as the sidebar, holding the site dropdown. */}
          <div data-testid="frame-corner" className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 tab:w-[72px] tab:flex-none tab:justify-center tab:border-r tab:border-line tab:px-2.5 full:w-[244px] full:justify-start">
            {/* A visitor has no site to switch, so the corner names the product instead. */}
            {visitor ? (
              <Link href="/app/wait" aria-label="W3GENT home" className="flex shrink-0 items-center gap-2.5 text-[15px] font-semibold tracking-tight text-ink">
                <img src="/brand/icon-colour-on-dark.svg" alt="" className="h-6 w-9 shrink-0" />
                <span className="tab:hidden full:block">W3GENT</span>
              </Link>
            ) : (
              <div className="min-w-0 max-w-[260px] flex-1">
                <SiteSwitcher currentId={siteId} />
              </div>
            )}
          </div>
          <button type="button" onClick={toggleSide} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={expanded} title={expanded ? "Collapse sidebar" : "Expand sidebar"} className="hidden size-10 shrink-0 items-center justify-center rounded-xl text-dim hover:bg-white/[0.05] hover:text-ink tab:flex">
            <IconMenu size={18} />
          </button>
          <button
            type="button"
            onClick={() => setPaletteSignal((n) => n + 1)}
            aria-label="Search or ask"
            title={`Search or ask (${shortcut})`}
            className="ml-auto flex h-10 min-w-10 shrink-0 items-center justify-center gap-2.5 rounded-xl border border-line bg-well px-3 text-[13px] text-faint hover:text-dim desk:w-[240px] desk:justify-start"
          >
            <IconSearch size={16} />
            <span className="hidden flex-1 text-left desk:block">Search</span>
            <kbd className="hidden rounded-md border border-white/10 px-1.5 font-mono text-[11px] desk:inline">{shortcut}</kbd>
          </button>
          <AgentFiles />
          <Link href="/app/inbox" aria-label={unread ? `Alerts, ${unread} new` : "Alerts"} title="Alerts" className="relative hidden size-10 shrink-0 items-center justify-center rounded-xl border border-line text-dim hover:text-ink tab:flex">
            <IconBell size={17} />
            {unread ? <span className="absolute -top-1 -right-1 rounded-full bg-ember px-1.5 text-[10px] font-bold text-[#170a05]">{unread}</span> : null}
          </Link>
          <button
            type="button"
            onClick={() => ask.open()}
            aria-label="Ask agent"
            title="Ask agent"
            className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-ember/40 bg-ember/[0.1] px-3 text-sm text-ink hover:bg-ember/[0.18]"
          >
            <IconSpark size={17} className="shrink-0 text-ember" />
            <span className="hidden tab:block">Ask agent</span>
          </button>
        </header>

        <div className="flex">
          <aside
            aria-label="W3GENT"
            className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-[72px] shrink-0 flex-col gap-1.5 border-r border-line bg-[#0d1014] p-2.5 tab:flex full:w-[244px] full:p-3"
          >
            {/* Only the list scrolls: the aside itself must not clip the switcher's menu, which opens past its edge. */}
            <nav aria-label="Main" className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
              {siteItems.length ? group(site?.verified === false ? "Site" : "Your site") : null}
              {siteItems.map((i) => (
                <NavLink key={i.href} item={i} />
              ))}
              {group("You")}
              <NavLink item={dashboard} />
              <NavLink item={{ ...wait, active: path.startsWith("/app/wait") || (!base && path === "/app") }} />
              <NavLink item={inbox} />
              <NavLink item={receipts} />
              {group("Explore")}
              <NavLink item={trip} />
              <NavLink item={discover} />
              <NavLink item={compare} />
              <NavLink item={watches} />
            </nav>
            <NavLink item={docs} />
            <NavLink item={settings} />
          </aside>

          <div className="min-w-0 flex-1 p-3 pb-28 tab:p-5">
            <main id="main">{children}</main>
          </div>
        </div>

        <nav
          aria-label="Main"
          className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-4 rounded-[24px] border border-white/[0.08] bg-[#171a20]/95 px-1 pt-2.5 pb-3 shadow-[0_10px_30px_rgba(0,0,0,.5)] backdrop-blur tab:hidden"
        >
          {(base
            ? [
                { href: base, label: "Overview", icon: <IconOverview size={22} />, active: path === base || path === "/app" },
                { ...siteItems[2], icon: <IconSignal size={22} /> },
                { ...inbox, icon: <IconInbox size={22} /> },
              ]
            : [
                { ...wait, icon: <IconClock size={22} /> },
                { ...inbox, icon: <IconInbox size={22} /> },
                { ...receipts, icon: <IconReceipt size={22} /> },
              ]
          ).map((i) => (
            <Link key={i.label} href={i.href} aria-current={i.active ? "page" : undefined} className={`relative flex flex-col items-center gap-1 text-[10px] font-medium ${i.active ? "text-ember" : "text-faint"}`}>
              {i.icon}
              {i.label}
              {"badge" in i && i.badge ? <span className="absolute -top-1 left-[56%] rounded-full bg-ember px-1.5 text-[10px] font-bold text-[#170a05]">{i.badge}</span> : null}
            </Link>
          ))}
          <button ref={moreButton} type="button" onClick={() => setMore(true)} aria-expanded={more} className="flex flex-col items-center gap-1 text-[10px] font-medium text-faint">
            <IconMenu size={22} />
            More
          </button>
        </nav>

        {more ? (
          <div className="fixed inset-0 z-40 flex items-end bg-black/55 tab:hidden" onClick={() => setMore(false)}>
            <div ref={moreSheet} role="dialog" aria-modal="true" aria-label="More" className="ws-panel ws-pop m-3 max-h-[80dvh] w-full overflow-y-auto p-2" onClick={(e) => e.stopPropagation()}>
              {[
                dashboard,
                ...(base ? [siteItems[1], siteItems[3], siteItems[4], wait, watches, receipts] : [watches]),
                trip,
                discover,
                { ...compare, label: "Compare sites" },
                docs,
                settings,
              ].map((i) => (
                <Link key={i.href} href={i.href} className="flex items-center gap-3 rounded-xl px-3 py-3.5 text-[15px] text-ink hover:bg-white/[0.05]">
                  <span className="text-dim">{i.icon}</span>
                  {i.label}
                </Link>
              ))}
              <button type="button" popoverTarget="agent-files" className="flex w-full items-center gap-3 rounded-xl px-3 py-3.5 text-[15px] text-ink hover:bg-white/[0.05]">
                <span className="text-dim"><IconLayers /></span>
                Agent files
              </button>
            </div>
          </div>
        ) : null}

        <Tutorial />
        <CommandPalette currentSiteId={siteId} openSignal={paletteSignal} />
      </div>
    </SitesContext.Provider>
  );
}

// The workspace shell: one frame for every /app page, owning the site list, the Ask panel and the palette.
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AskProvider>
      <Shell>{children}</Shell>
    </AskProvider>
  );
}
