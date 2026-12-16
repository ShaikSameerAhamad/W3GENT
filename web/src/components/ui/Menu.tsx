"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// A button that opens a menu. Arrow keys move through items, Esc closes and returns focus, a click
// outside closes. Items are links or buttons with role="menuitem".
export default function Menu({ trigger, label, menuLabel, children, align = "left", className = "", triggerClass = "", menuClass = "", float = false }: { trigger: ReactNode; label: string; menuLabel?: string; children: ReactNode; align?: "left" | "right"; className?: string; triggerClass?: string; menuClass?: string; float?: boolean }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties | undefined>(undefined);
  const box = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const items = () => [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]') ?? [])];
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useLayoutEffect(() => {
    if (!open || !float) return setPlace(undefined);
    const t = btn.current!.getBoundingClientRect();
    const m = box.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(t.left, innerWidth - m.width - 8));
    const below = t.bottom + 4;
    const top = below + m.height <= innerHeight - 8 ? below : Math.max(8, t.top - 4 - m.height);
    setPlace({ position: "fixed", left, top, right: "auto" });
  }, [open, float]);
  const close = () => {
    setOpen(false);
    btn.current?.focus();
  };
  return (
    <div
      ref={wrap}
      className={`relative ${className}`}
      onKeyDown={(e) => {
        if (!open) return;
        const list = items();
        const i = list.indexOf(document.activeElement as HTMLElement);
        if (e.key === "Escape") close();
        else if (e.key === "ArrowDown") list[(i + 1) % list.length]?.focus();
        else if (e.key === "ArrowUp") list[(i - 1 + list.length) % list.length]?.focus();
        else if (e.key === "Tab") setOpen(false);
        else return;
        if (e.key !== "Tab") e.preventDefault();
      }}
    >
      <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} className={triggerClass} onClick={() => setOpen((o) => !o)}>
        {trigger}
      </button>
      {open ? (
        <div
          ref={box}
          role="menu"
          aria-label={menuLabel ?? label}
          style={float ? (place ?? { position: "fixed", visibility: "hidden" }) : undefined}
          className={`u-menu ws-pop ${align === "right" ? "right-0" : "left-0"} top-[calc(100%+4px)] ${menuClass}`}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('[role="menuitem"], [role="menuitemradio"]')) setOpen(false);
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
