"use client";
import { siteDisplayName } from "@/lib/app/site-name.js";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSites, type ShellSite } from "@/components/shell/useSites";
import { IconChevrons, IconCheck, IconPlus } from "@/components/shell/icons";

const host = (s: ShellSite) => {
  try {
    return new URL(s.networkUrl).host;
  } catch {
    return s.origin;
  }
};

// The site switcher: the open site, and a menu attached to it with the sites this workspace verified,
// the ones it follows, and "Add a site". `placement` keeps the menu beside the icon rail.
export default function SiteSwitcher({ currentId, variant }: { currentId: string | null; variant: "sidebar" | "topbar" }) {
  const router = useRouter();
  const { sites, yours, following } = useSites();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const current = (sites ?? []).find((s) => s.id === currentId) ?? null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"], [role="menuitemradio"], [role="menuitem"]')?.focus());
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  // Arrow keys move between the menu's rows.
  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"], [role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };

  const Row = ({ s }: { s: ShellSite }) => (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={s.id === currentId}
      onClick={() => go(`/app/s/${s.id}`)}
      className="flex w-full items-center gap-3 rounded-[11px] px-2.5 py-2 text-left outline-none hover:bg-white/[0.05] focus-visible:bg-white/[0.06]"
    >
      <span className={`${s.verified ? "ws-mark" : "ws-mark-off"} size-[30px] shrink-0 rounded-[9px]`} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-ink">{siteDisplayName(s)}</span>
        <span className="truncate text-xs text-faint">{host(s)}</span>
      </span>
      {s.id === currentId ? <IconCheck size={16} className="shrink-0 text-ember" /> : null}
    </button>
  );

  const rail = variant === "sidebar";
  return (
    <div ref={wrap} className="relative w-full">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={current ? `Site: ${siteDisplayName(current)}. Switch site` : "Choose a site"}
        title={rail ? (current ? siteDisplayName(current) : "Choose a site") : undefined}
        className={`flex w-full items-center gap-3 rounded-[14px] border border-white/[0.07] bg-raised p-2 text-left outline-none transition-colors hover:border-white/15 ${
          rail ? "justify-center border-transparent bg-transparent p-1.5 desk:justify-start desk:border-white/[0.07] desk:bg-raised desk:p-2" : ""
        }`}
      >
        <span className={`${current && !current.verified ? "ws-mark-off" : "ws-mark"} size-[34px] shrink-0`} aria-hidden="true" />
        <span className={`min-w-0 flex-1 ${rail ? "hidden desk:block" : ""}`}>
          <span className="block truncate text-sm font-semibold text-ink">{current ? siteDisplayName(current) : "Choose a site"}</span>
          <span className="block truncate text-xs text-faint">{current ? (current.verified ? "Verified owner" : "Public view") : "No site open"}</span>
        </span>
        <IconChevrons size={16} className={`shrink-0 text-faint ${rail ? "hidden desk:block" : ""}`} />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Switch site"
          onKeyDown={onMenuKey}
          className={`ws-panel ws-pop absolute z-50 w-[300px] max-w-[calc(100vw-24px)] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,.6)] ${
            rail ? "top-0 left-[calc(100%+14px)] desk:top-[calc(100%+8px)] desk:left-0" : "top-[calc(100%+8px)] left-0"
          }`}
        >
          {yours.length ? (
            <>
              <p className="px-2.5 pt-2.5 pb-1.5 text-xs text-faint">Your sites</p>
              {yours.map((s) => (
                <Row key={s.id} s={s} />
              ))}
            </>
          ) : null}
          {following.length ? (
            <>
              <p className="px-2.5 pt-2.5 pb-1.5 text-xs text-faint">
                Following <span className="text-white/30">· public view</span>
              </p>
              {following.map((s) => (
                <Row key={s.id} s={s} />
              ))}
            </>
          ) : null}
          {yours.length || following.length ? <div className="mx-1 my-1.5 h-px bg-line" /> : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => go("/app?add=1")}
            className="flex w-full items-center gap-3 rounded-[11px] px-2.5 py-2 text-left outline-none hover:bg-white/[0.05] focus-visible:bg-white/[0.06]"
          >
            <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] border border-dashed border-ember/45 text-ember" aria-hidden="true">
              <IconPlus size={14} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium text-ember">Add a site</span>
              <span className="text-xs text-faint">Paste its address</span>
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
