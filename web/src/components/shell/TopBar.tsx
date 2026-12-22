"use client";
import Link from "next/link";
import AgentFiles from "@/components/shell/AgentFiles";
import { IconSearch, IconSpark, IconBell, IconMenu } from "@/components/shell/icons";

export type Crumb = { label: string; href?: string };

// Two-level pages get a breadcrumb; single-level pages show none (their heading says where you are).
export function crumbsFor(path: string): Crumb[] {
  const w = path.match(/^\/app\/(?:waits|watches|wait)\/([^/]+)(?:\/(?:alert|event)\/[^/]+)?\/?$/);
  if (path === "/app/waits/new" || path === "/app/wait/new" || path === "/app/wait") return [{ label: "Waits", href: "/app/waits" }, { label: "New wait" }];
  if (w && w[1] !== "new") {
    const alert = /\/(?:alert|event)\//.test(path);
    return alert ? [{ label: "Waits", href: "/app/waits" }, { label: "Wait", href: `/app/waits/${w[1]}` }, { label: "Alert" }] : [{ label: "Waits", href: "/app/waits" }, { label: "Wait" }];
  }
  return [];
}

// The top bar: breadcrumb (two-level pages only), Search or ask, Agent files, the bell, Ask agent.
export default function TopBar({ path, unread, shortcut, onSearch, onAsk, askOpen = false, onToggleSide, expanded, phoneSites }: { path: string; unread: number; shortcut: string; onSearch: () => void; onAsk: () => void; askOpen?: boolean; onToggleSide: () => void; expanded: boolean; phoneSites?: React.ReactNode }) {
  const crumbs = crumbsFor(path);
  return (
    <header data-app-header className="sticky top-0 z-[35] flex h-[52px] items-center gap-2 border-b border-line bg-page/90 px-3 backdrop-blur tab:pr-5 tab:pl-4">
      <Link href="/" className="flex shrink-0 items-center tab:hidden" aria-label="W3GENT home">
        <img src="/brand/icon-colour-on-dark.svg" alt="" className="h-5 w-auto" />
      </Link>
      {/* Phones have no sidebar: the My sites switcher sits here instead, except on a page inside
          another, where the way back needs the room. */}
      {crumbs.length ? null : <div className="min-w-0 flex-1 tab:hidden">{phoneSites}</div>}
      <button type="button" onClick={onToggleSide} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={expanded} title={expanded ? "Collapse sidebar" : "Expand sidebar"} className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-hover hover:text-ink tab:flex">
        <IconMenu size={16} />
      </button>
      {crumbs.length ? (
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1 tab:flex-none">
          <ol className="flex min-w-0 items-center gap-1.5 text-[13.5px] text-faint">
            {crumbs.map((c, i) => (
              <li key={i} className="flex min-w-0 items-center gap-1.5">
                {i ? <span aria-hidden="true">/</span> : null}
                {c.href ? (
                  <Link href={c.href} className="truncate hover:text-ink">
                    {c.label}
                  </Link>
                ) : (
                  <b aria-current="page" className="truncate font-medium text-ink">
                    {c.label}
                  </b>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="hidden flex-1 tab:block" />
      <button
        type="button"
        onClick={onSearch}
        aria-label="Search or ask"
        title={`Search or ask (${shortcut})`}
        className="flex h-8 min-w-8 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-well px-2.5 text-[13px] text-faint hover:text-dim desk:w-[260px] desk:justify-start"
      >
        <IconSearch size={15} />
        <span className="hidden flex-1 text-left desk:block">Search or ask</span>
        <kbd className="hidden rounded border border-line2 px-1.5 text-[11px] desk:inline">{shortcut}</kbd>
      </button>
      <AgentFiles />
      <Link href="/app/inbox" aria-label={unread ? `Alerts, ${unread} new` : "Alerts"} title="Alerts" className="relative hidden size-8 shrink-0 items-center justify-center rounded-lg text-dim hover:bg-hover hover:text-ink tab:flex">
        <IconBell size={16} />
        {unread ? <span data-testid="bell-dot" className="absolute top-[7px] right-[7px] size-1.5 rounded-full bg-ember" aria-hidden="true" /> : null}
      </Link>
      <button type="button" onClick={onAsk} aria-label="Ask agent" title="Ask agent" aria-controls="ask-panel" aria-expanded={askOpen} className="u-b shrink-0" data-v="primary" data-size="sm">
        <IconSpark size={15} className="shrink-0" />
        <span className="hidden tab:inline">Ask agent</span>
      </button>
    </header>
  );
}
