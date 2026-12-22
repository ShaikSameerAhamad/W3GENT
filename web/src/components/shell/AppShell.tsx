"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { homePath } from "@/lib/app/routes.js";
import { useEffect, useRef, useState } from "react";
import { SitesContext, useSitesState } from "@/components/shell/useSites";
import { AskProvider, useAsk } from "@/components/shell/AskPanel";
import CommandPalette from "@/components/shell/CommandPalette";
import Tutorial from "@/components/shell/Tutorial";
import Sidebar, { mainItems, sitePages, type NavItem } from "@/components/shell/Sidebar";
import MySites, { type Shown } from "@/components/shell/MySites";
import TopBar from "@/components/shell/TopBar";
import { ToastProvider } from "@/components/ui/Toast";
import { IconLayers, IconMenu, IconOverview, IconSignal, IconPlus } from "@/components/shell/icons";

const SITE_PATH = /^\/app\/s\/(site_[0-9a-f]{12})(?:\/|$)/;

function Shell({ children }: { children: React.ReactNode }) {
  const path = homePath(usePathname());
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

  // The site under My sites: the one in the URL, else the last one visited, else the first; with no
  // sites, the read-only example when it is configured.
  const list = sites.sites ?? [];
  const pathSite = path.match(SITE_PATH)?.[1] ?? null;
  const known = (id: string | null) => Boolean(id && list.some((s) => s.id === id));
  const siteId = pathSite ?? (known(sites.lastSiteId) ? sites.lastSiteId : (list[0]?.id ?? null));
  const site = list.find((s) => s.id === siteId) ?? null;
  const shown: Shown =
    sites.sites === null || (!list.length && sites.example === undefined) ? { kind: "loading" } : site ? { kind: "site", site } : !list.length && sites.example ? { kind: "example", name: sites.example.name } : { kind: "none" };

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
  // Watch alerts not seen yet: the same number the Inbox shows, so opening a page isn't an Inbox visit.
  useEffect(() => {
    fetch("/api/watches", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setUnread(Number(d?.unread ?? 0)))
      .catch(() => null);
    setMore(false);
  }, [path]);
  // The Inbox's "Mark all as seen" clears the bell without waiting for the next page change.
  useEffect(() => {
    const onUnread = (e: Event) => setUnread(Number((e as CustomEvent).detail ?? 0));
    window.addEventListener("w3gent:unread", onUnread);
    return () => window.removeEventListener("w3gent:unread", onUnread);
  }, []);

  const expanded = side === "open" || (side === "auto" && roomy);
  const toggleSide = () => {
    const next = expanded ? "closed" : "open";
    setSide(next);
    try {
      localStorage.setItem("w3gent-sidebar", next);
    } catch {}
  };
  const m = mainItems(path, unread);
  const pages = sitePages(shown, path);
  const shortcut = isMac ? "⌘K" : "Ctrl K";
  const phoneBar: NavItem[] =
    shown.kind === "site"
      ? [
          { ...pages[0], label: "Overview", icon: <IconOverview size={22} /> },
          ...(shown.site.verified ? [{ ...pages.find((p) => p.label === "Callers")!, icon: <IconSignal size={22} /> }] : [{ ...m.waits, icon: m.waits.icon }]),
          m.inbox,
        ]
      : [m.dashboard, m.inbox, m.waits];
  const sheetItems: NavItem[] = [m.dashboard, m.waits, m.receipts, m.discover, m.tour, ...pages, m.docs, m.settings].filter((i) => !phoneBar.some((b) => b.href === i.href));

  return (
    <SitesContext.Provider value={sites}>
      <div
        data-side={side}
        className="u-app flex min-h-dvh bg-page text-ink"
        // Older components (trust card, listing, capabilities) use the landing tokens; inside the
        // workspace those tokens take the workspace's surfaces so every page reads as one product.
        style={{ "--color-surface": "#13161c", "--color-divider": "rgba(255,255,255,.08)", "--color-charcoal": "#0b0d11", "--color-muted": "#9aa0aa", "--color-ivory": "#f4efe6" } as React.CSSProperties}
      >
        <Sidebar path={path} unread={unread} shown={shown} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar path={path} unread={unread} shortcut={shortcut} onSearch={() => setPaletteSignal((n) => n + 1)} onAsk={() => ask.open()} askOpen={ask.isOpen} onToggleSide={toggleSide} expanded={expanded} phoneSites={<MySites shown={shown} compact />} />
          <main id="main" className="w-full max-w-[1180px] min-w-0 px-4 pt-5 pb-28 tab:px-10 tab:pt-7 tab:pb-24">
            {children}
          </main>
        </div>

        {/* Shown once the sites are known, so the tabs never switch under a finger. */}
        {shown.kind === "loading" ? null : (
          <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-30 grid grid-cols-4 rounded-[18px] border border-line2 bg-raised/95 px-1 pt-2.5 pb-3 shadow-[0_10px_30px_rgba(0,0,0,.5)] backdrop-blur tab:hidden">
            {phoneBar.map((i) => (
              <Link key={i.href} href={i.href} aria-current={i.active ? "page" : undefined} className={`relative flex flex-col items-center gap-1 text-[10px] font-medium ${i.active ? "text-ember-ink" : "text-faint"}`}>
                {i.icon}
                {i.label}
                {i.badge ? <span className="absolute -top-1 left-[56%] rounded-full bg-ember px-1.5 text-[10px] font-bold text-[#170a05]">{i.badge}</span> : null}
              </Link>
            ))}
            <button ref={moreButton} type="button" onClick={() => setMore(true)} aria-expanded={more} className="flex flex-col items-center gap-1 text-[10px] font-medium text-faint">
              <IconMenu size={22} />
              More
            </button>
          </nav>
        )}

        {more ? (
          <div className="fixed inset-0 z-40 flex items-end bg-black/55 tab:hidden" onClick={() => setMore(false)}>
            <div ref={moreSheet} role="dialog" aria-modal="true" aria-label="More" className="u-pn ws-pop m-3 max-h-[80dvh] w-full overflow-y-auto p-2" onClick={(e) => e.stopPropagation()}>
              {sheetItems.map((i) => (
                <Link key={i.href} href={i.href} aria-current={i.active ? "page" : undefined} className="flex items-center gap-3 rounded-lg px-3 py-3 text-[15px] text-ink hover:bg-hover">
                  <span className="text-dim">{i.icon}</span>
                  {i.label}
                </Link>
              ))}
              {shown.kind !== "site" ? (
                <Link href="/app/add-site" className="flex items-center gap-3 rounded-lg px-3 py-3 text-[15px] text-ember-ink hover:bg-hover">
                  <IconPlus size={18} />
                  Add your site
                </Link>
              ) : null}
              <button type="button" popoverTarget="agent-files" className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-[15px] text-ink hover:bg-hover">
                <span className="text-dim">
                  <IconLayers />
                </span>
                Agent files
              </button>
            </div>
          </div>
        ) : null}

        <Tutorial />
        <CommandPalette currentSiteId={site?.id ?? null} openSignal={paletteSignal} />
      </div>
    </SitesContext.Provider>
  );
}

// The workspace shell: one frame for every /app page, owning the site list, the Ask panel, toasts and the palette.
export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AskProvider>
      <ToastProvider>
        <Shell>{children}</Shell>
      </ToastProvider>
    </AskProvider>
  );
}
