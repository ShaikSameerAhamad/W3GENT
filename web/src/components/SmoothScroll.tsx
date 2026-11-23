"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { registerGsap, usePrefersReducedMotion } from "@/lib/motion";
import { loading } from "@/lib/loading";

/**
 * Lenis smooth scrolling driven by the GSAP ticker so ScrollTrigger pins/scrubs stay in sync.
 * Disabled entirely for prefers-reduced-motion (native scrolling).
 */
export default function SmoothScroll() {
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const { gsap, ScrollTrigger } = registerGsap();
    if (reduced) return;
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 0.9 });
    lenis.on("scroll", ScrollTrigger.update);
    // locked while the intro loader is up; released (and ScrollTrigger re-measured) when it reveals the page
    if (!loading.isRevealed()) lenis.stop();
    const offReveal = loading.onReveal(() => {
      lenis.scrollTo(0, { immediate: true });
      lenis.start();
      ScrollTrigger.refresh();
    });
    const raf = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    // in-page anchor links glide too
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute("href")!;
      if (id.length < 2) return;
      const el = document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      lenis.scrollTo(el as HTMLElement, { offset: 0 });
    };
    document.addEventListener("click", onClick);
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    return () => {
      offReveal();
      document.removeEventListener("click", onClick);
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  }, [reduced]);

  return null;
}
