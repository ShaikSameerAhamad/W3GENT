"use client";

import { useEffect, useRef, useState } from "react";
import { loading } from "@/lib/loading";

const MAX_WAIT_MS = 25000; // safety net on very slow connections: reveal anyway, loading continues in background
const MIN_SHOW_MS = 900; // avoid a flash on fast/cached loads

/**
 * Intro loader: W3 mark in a diamond inside a ring, with a progress bar.
 * Stays until fonts, the hero globe and the 3D gauntlet are downloaded and pre-warmed on the GPU,
 * then fades away and hands control (scrolling) to the page.
 */
export default function Loader() {
  const [gone, setGone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("is-loading");
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    document.fonts?.ready.then(() => loading.done("fonts"));

    const t0 = performance.now();
    let shown = 0;
    let raf = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      setLeaving(true);
      html.classList.remove("is-loading");
      loading.reveal();
      window.setTimeout(() => setGone(true), 900);
    };
    // the bar eases toward the real (weighted) progress so it always moves smoothly
    const tick = (now: number) => {
      const target = loading.total();
      shown += (target - shown) * 0.08;
      if (target >= 1 && 1 - shown < 0.004) shown = 1;
      if (bar.current) bar.current.style.transform = `scaleX(${shown})`;
      if (pct.current) pct.current.textContent = String(Math.round(shown * 100)).padStart(2, "0");
      const elapsed = now - t0;
      if ((loading.complete() && shown >= 1 && elapsed > MIN_SHOW_MS) || elapsed > MAX_WAIT_MS) {
        if (shown < 1 && bar.current) bar.current.style.transform = "scaleX(1)";
        window.setTimeout(finish, 220);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      html.classList.remove("is-loading");
    };
  }, []);

  if (gone) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading W3GENT"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-charcoal transition-[opacity,transform] duration-[900ms] ease-[cubic-bezier(0.7,0,0.2,1)] ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[60vmin] w-[60vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(233,74,35,0.16),transparent)]" aria-hidden />

      {/* ring + diamond + mark */}
      <div className={`relative h-44 w-44 transition-transform duration-[900ms] ease-[cubic-bezier(0.7,0,0.2,1)] md:h-52 md:w-52 ${leaving ? "scale-110" : "scale-100"}`} aria-hidden>
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
          <defs>
            <linearGradient id="ld-arc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff8a5e" />
              <stop offset="100%" stopColor="#e94a23" stopOpacity="0" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(255,245,228,0.08)" strokeWidth="1.5" />
          <circle cx="100" cy="100" r="92" fill="none" stroke="url(#ld-arc)" strokeWidth="2" strokeLinecap="round" strokeDasharray="150 430" className="origin-center animate-[spin_1.6s_linear_infinite]" />
        </svg>
        <div className="absolute inset-[22%] rotate-45 rounded-[22%] bg-[linear-gradient(160deg,#1c2129,#0d1015)] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_0_0_1px_rgba(255,245,228,0.1),0_20px_50px_-20px_rgba(233,74,35,0.6)]" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon-colour-on-dark.svg" alt="" className="absolute left-1/2 top-1/2 w-[38%] -translate-x-1/2 -translate-y-1/2" />
      </div>

      {/* progress bar */}
      <div className="mt-14 w-[min(420px,72vw)]">
        <div className="relative h-[3px] overflow-hidden rounded-full bg-ivory/10">
          <div ref={bar} className="absolute inset-0 origin-left scale-x-0 rounded-full bg-gradient-to-r from-[#c83c19] via-[#e94a23] to-[#ff8a5e] shadow-[0_0_12px_rgba(233,74,35,0.8)]" />
        </div>
        <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.28em] text-ivory/45">
          <span>Loading experience</span>
          <span><span ref={pct}>00</span>%</span>
        </div>
      </div>
    </div>
  );
}
