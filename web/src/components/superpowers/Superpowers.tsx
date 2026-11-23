"use client";

import { useEffect, useRef, useState } from "react";
import { superpowers } from "@/content/site";
import { registerGsap, smoothstep, usePrefersReducedMotion } from "@/lib/motion";
import { loading } from "@/lib/loading";
import type { GauntletStage } from "./gauntletStage";

// versioned filename: models are cached as immutable for a year, so a new export gets a new name
const MODEL_URL = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("model") ?? "/models/gauntlet-powerup.v2.web.glb";
const P = { intro: 0.06, powersEnd: 0.54 }; // must match TIMELINE in gauntletStage.ts
type Phase = { kind: "intro" } | { kind: "power"; index: number } | { kind: "assembly" };

function phaseFor(p: number): Phase {
  if (p < P.intro) return { kind: "intro" };
  if (p < P.powersEnd) return { kind: "power", index: Math.min(3, Math.floor(((p - P.intro) / (P.powersEnd - P.intro)) * 4)) };
  return { kind: "assembly" };
}

/**
 * Section 03 — a pinned scene (handoff p.08–16): fixed heading; left navigation with only
 * Discover / Connect / Create / Act during the powers; one stone at a time on the right;
 * then the navigation disappears, the hand rises, stones lock on the knuckles and power up.
 * Scroll forward = state forward; reverse scroll rewinds (GSAP ScrollTrigger scrub).
 */
export default function Superpowers() {
  const reduced = usePrefersReducedMotion();
  const section = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLElement>(null);
  const stageRef = useRef<GauntletStage | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "intro" });
  const [loaded, setLoaded] = useState(false);

  // lazy-create the WebGL stage shortly before the section arrives; render only while near the viewport
  useEffect(() => {
    const el = section.current!;
    let stage: GauntletStage | null = null;
    let cancelled = false;
    let started = false;
    const start = async () => {
      if (started) return;
      started = true;
      near.disconnect();
        const { GauntletStage } = await import("./gauntletStage");
        if (cancelled) return;
        stage = new GauntletStage(host.current!, MODEL_URL, (v) => loading.set("gauntlet", v));
        stageRef.current = stage;
        (window as unknown as { __sp?: GauntletStage }).__sp = stage; // diagnostics hook (read-only use)
        if (reduced) stage.setProgress(1, true);
        stage.ready
          .then(() => !cancelled && setLoaded(true))
          .catch(() => {})
          .finally(() => loading.done("gauntlet")); // never block the intro loader, even on failure
        visible.observe(el);
    };
    const near = new IntersectionObserver(([e]) => e.isIntersecting && start(), { rootMargin: "200% 0px" });
    // start immediately: the intro loader covers the download + GPU warm-up, so the page is smooth once revealed
    const idleId = window.setTimeout(() => start(), 0);
    const visible = new IntersectionObserver(([e]) => stage?.setActive(e.isIntersecting), { rootMargin: "20% 0px" });
    near.observe(el);
    return () => {
      cancelled = true;
      window.clearTimeout(idleId);
      near.disconnect();
      visible.disconnect();
      stage?.dispose();
      stageRef.current = null;
    };
  }, [reduced]);

  // pinned, scrubbed scroll choreography
  useEffect(() => {
    if (reduced) return;
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      let last = "";
      let lastO = -1;
      const apply = (p: number) => {
        stageRef.current?.setProgress(p);
        // after the lock the camera pulls back to the whole powered gauntlet; the heading steps aside
        const lockP = stageRef.current?.lockProgress ?? 0.86;
        const o = Math.round((1 - smoothstep(lockP + 0.01, lockP + 0.045, p)) * 1000) / 1000;
        if (heading.current && o !== lastO) {
          lastO = o;
          heading.current.style.opacity = String(o);
          heading.current.style.transform = `translate3d(0,${(1 - o) * -24}px,0)`;
        }
        const ph = phaseFor(p);
        const key = ph.kind === "power" ? `p${ph.index}` : ph.kind;
        if (key !== last) {
          last = key;
          setPhase(ph);
        }
      };
      // Eased scrub: scroll input (wheel notches, trackpad bursts, touch flicks) is smoothed over ~0.9 s by GSAP,
      // time-based and frame-rate independent. Stage, menu and heading all read this ONE eased value, so they
      // glide together and never drift apart. Scrolling back rewinds the same way.
      const proxy = { p: 0 };
      gsap.to(proxy, {
        p: 1,
        ease: "none",
        onUpdate: () => apply(proxy.p),
        scrollTrigger: {
          trigger: section.current,
          start: "top top",
          end: () => `+=${window.innerHeight * 8}`,
          pin: true,
          scrub: 0.9,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
    }, section);
    return () => ctx.revert();
  }, [reduced]);

  const active = phase.kind === "power" ? phase.index : -1;
  const navHidden = phase.kind === "assembly";

  // stable React-owned wrapper: GSAP inserts its pin-spacer inside it (avoids removeChild errors on unmount)
  return (
    <div>
    <section
      ref={section}
      id="superpowers"
      className={`relative overflow-hidden bg-charcoal ${reduced ? "py-24" : "h-[100svh]"}`}
      aria-labelledby="sp-title"
    >
      {/* WebGL stage */}
      <div
        ref={host}
        className={`${reduced ? "relative mx-auto mt-10 h-[70svh] max-w-[1200px]" : "absolute inset-0"} transition-opacity duration-1000 ${loaded ? "opacity-100" : "opacity-0"}`}
      />
      {!loaded && (
        <p className="microcopy pointer-events-none absolute bottom-10 left-1/2 -translate-x-1/2" aria-hidden>
          Loading scene
        </p>
      )}

      {/* fixed heading while pinned */}
      <header ref={heading} className={`${reduced ? "relative" : "pointer-events-none absolute inset-x-0 top-0"} z-10 px-6 pt-24 text-center md:pt-28`}>
        <h2 id="sp-title" className="text-[clamp(2rem,4.2vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.03em]">
          <span className="text-sheen pb-1">{superpowers.headline}</span>
        </h2>
        <p className="mx-auto mt-4 max-w-[36rem] text-sm text-ivory/70 md:text-base">{superpowers.body}</p>
      </header>

      {/* left navigation: only the four powers, only during the powers (hidden for assembly + power-up) */}
      {reduced ? (
        <ol className="relative z-10 mx-auto mt-10 grid max-w-[1100px] gap-6 px-6 sm:grid-cols-2 lg:grid-cols-4">
          {superpowers.powers.map((pw) => (
            <li key={pw.id} className="border-t border-divider pt-4">
              <span className="mb-3 block h-2 w-2 rounded-full" style={{ background: pw.color }} />
              <h3 className="text-lg font-semibold">{pw.label}</h3>
              <p className="mt-1 text-sm text-ivory/70">{pw.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <nav
          aria-label="Superpowers"
          className={`absolute z-10 transition-all duration-700 ease-out ${
            navHidden ? "pointer-events-none opacity-0 -translate-x-6" : "opacity-100"
          } inset-x-0 top-[calc(6rem+11.5rem)] px-6 md:inset-x-auto md:left-[8vw] md:top-1/2 md:mt-10 md:-translate-y-1/2 md:px-0`}
        >
          <ol className="flex justify-center gap-5 md:flex-col md:gap-0 md:border-l md:border-divider">
            {superpowers.powers.map((pw, i) => {
              const on = i === active;
              return (
                <li key={pw.id} className="relative md:flex md:items-start md:gap-8 md:py-3 md:pl-6">
                  <span
                    className={`absolute -left-px top-0 hidden h-full w-[2px] transition-colors duration-500 md:block ${on ? "" : "bg-transparent"}`}
                    style={on ? { background: pw.color } : undefined}
                    aria-hidden
                  />
                  <span
                    className={`block text-sm transition-colors duration-500 md:w-28 md:text-[17px] ${on ? "font-semibold" : "text-ivory/45"}`}
                    style={on ? { color: pw.color } : undefined}
                    aria-current={on ? "step" : undefined}
                  >
                    {pw.label}
                  </span>
                  <span
                    className={`hidden max-w-[15rem] text-[15px] leading-snug text-ivory/80 transition-all duration-500 md:block ${
                      on ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-2 opacity-0"
                    }`}
                  >
                    {pw.text}
                  </span>
                </li>
              );
            })}
          </ol>
          {/* mobile: explanation under the row */}
          <p className="mx-auto mt-4 min-h-[2.8em] max-w-[20rem] text-center text-sm text-ivory/80 md:hidden" aria-live="polite">
            {active >= 0 ? superpowers.powers[active].text : ""}
          </p>
        </nav>
      )}

      {/* text equivalent of the motion for assistive tech */}
      <p className="sr-only">
        As you scroll, each capability is revealed with its stone: Discover, Connect, Create and Act. The four stones then
        lock onto the back of the W3GENT gauntlet as the hand closes into a fist and powers up.
      </p>
    </section>
    </div>
  );
}
