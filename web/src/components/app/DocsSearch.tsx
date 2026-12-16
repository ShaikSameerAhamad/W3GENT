"use client";
// Docs' search: hides the sections (and their group headings) whose words don't match. The docs
// themselves stay plain server-rendered text, so they read the same without JavaScript.
import { useEffect, useRef, useState, type ReactNode } from "react";

export default function DocsSearch({ children }: { children: ReactNode }) {
  const [q, setQ] = useState("");
  const [none, setNone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    root.querySelectorAll<HTMLElement>("section").forEach((s) => {
      const text = (s.textContent ?? "").toLowerCase();
      const hit = words.every((w) => text.includes(w));
      s.hidden = !hit;
      if (hit) shown++;
    });
    root.querySelectorAll<HTMLElement>("[data-docs-group]").forEach((g) => {
      g.hidden = !g.querySelector("section:not([hidden])");
    });
    setNone(words.length > 0 && shown === 0);
  }, [q]);
  return (
    <>
      <input type="search" aria-label="Search the docs" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the docs" className="u-in !h-10" />
      {none ? <p className="u-pn u-pad text-[13px] text-faint">Nothing in the docs matches.</p> : null}
      <div ref={box} className="space-y-5">
        {children}
      </div>
    </>
  );
}
