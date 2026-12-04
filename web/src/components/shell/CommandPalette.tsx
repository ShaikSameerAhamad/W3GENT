"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { buildCommands, filterCommands } from "@/lib/app/commands.js";
import { useAsk } from "@/components/shell/AskPanel";
import { useSites } from "@/components/shell/useSites";
import { IconSearch, IconSpark, IconArrowRight } from "@/components/shell/icons";

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

// Jump anywhere by typing: the open site's pages, the app's pages, every site, or ask the agent.
// Opens with ⌘K / Ctrl K anywhere, with "/" outside text fields, or from the header's Search.
export default function CommandPalette({ currentSiteId, openSignal }: { currentSiteId: string | null; openSignal: number }) {
  const router = useRouter();
  const ask = useAsk();
  const { sites } = useSites();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const items = useMemo(() => filterCommands(buildCommands({ sites: sites ?? [], currentSiteId }), q), [sites, currentSiteId, q]);
  const rows = items.length + 1; // the last row asks W3GENT

  const show = () => {
    opener.current = document.activeElement as HTMLElement | null;
    setQ("");
    setActive(0);
    setOpen(true);
  };
  const hide = () => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus?.());
  };
  useEffect(() => {
    if (openSignal) show();
  }, [openSignal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) hide();
        else show();
      } else if (e.key === "/" && !open && !ask.isOpen && !typing(e.target)) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  const choose = (i: number) => {
    setOpen(false);
    if (i < items.length) router.push(items[i].href);
    else ask.open(q.trim() || undefined);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return hide();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % rows);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + rows) % rows);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(Math.min(active, rows - 1));
    }
  };

  if (!open) return null;
  const row = (i: number) => `flex w-full items-center gap-3 rounded-[11px] px-3 py-2.5 text-left text-sm ${active === i ? "bg-white/[0.06] text-ink" : "text-dim"}`;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/55 p-3 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && hide()}>
      <div role="dialog" aria-modal="true" aria-label="Search or ask" className="ws-panel ws-pop w-full max-w-[620px] overflow-hidden" onKeyDown={onKeyDown}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <IconSearch size={18} className="text-faint" />
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            placeholder="Jump to a page or site, or ask the agent"
            aria-label="Search or ask"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={`palette-${active}`}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-faint"
          />
          <kbd className="rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[11px] text-faint">esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-auto p-2">
          {items.map((it, i) => (
            <li key={it.id} id={`palette-${i}`} role="option" aria-selected={active === i}>
              <button type="button" tabIndex={-1} onMouseEnter={() => setActive(i)} onClick={() => choose(i)} className={row(i)}>
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                <span className="truncate text-xs text-faint">{it.hint}</span>
              </button>
            </li>
          ))}
          <li id={`palette-${items.length}`} role="option" aria-selected={active === items.length}>
            <button type="button" tabIndex={-1} onMouseEnter={() => setActive(items.length)} onClick={() => choose(items.length)} className={row(items.length)}>
              <IconSpark size={16} className="text-ember" />
              <span className="min-w-0 flex-1 truncate">
                {q.trim() ? (
                  <>
                    Ask agent: <span className="text-ink">{q.trim()}</span>
                  </>
                ) : (
                  "Ask agent"
                )}
              </span>
              <IconArrowRight size={15} className="text-faint" />
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
