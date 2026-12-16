"use client";
import { useId, useRef, type ReactNode } from "react";

export type TabItem = { key: string; label: ReactNode; count?: ReactNode };
// WAI-ARIA tabs: arrow keys, Home and End move and select; the panel is labelled by its tab.
export function Tabs({ items, value, onChange, label, children }: { items: TabItem[]; value: string; onChange: (key: string) => void; label: string; children?: ReactNode }) {
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(0, items.findIndex((t) => t.key === value));
  const move = (i: number) => {
    const n = (i + items.length) % items.length;
    onChange(items[n].key);
    refs.current[n]?.focus();
  };
  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        className="u-tabs"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") move(at + 1);
          else if (e.key === "ArrowLeft") move(at - 1);
          else if (e.key === "Home") move(0);
          else if (e.key === "End") move(items.length - 1);
          else return;
          e.preventDefault();
        }}
      >
        {items.map((t, i) => (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={`${id}-tab-${t.key}`}
            aria-selected={t.key === value}
            aria-controls={`${id}-panel`}
            tabIndex={t.key === value ? 0 : -1}
            className="u-tb"
            onClick={() => onChange(t.key)}
          >
            {t.label}
            {t.count !== undefined && t.count !== null && t.count !== "" ? <span className="u-n">{t.count}</span> : null}
          </button>
        ))}
      </div>
      {children !== undefined ? (
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`}>
          {children}
        </div>
      ) : null}
    </>
  );
}
