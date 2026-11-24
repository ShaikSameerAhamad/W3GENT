"use client";

import { useEffect, useState } from "react";
import { CTA_LABEL, STUDIO_URL } from "@/content/site";

/**
 * Floating glass navigation: full approved wordmark at the top of the page, approved W3 icon after scrolling.
 * Only the brand mark and the single "Launch Studio" action (no invented links).
 */
export default function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4 md:pt-5">
      <nav
        aria-label="Primary"
        className={`pointer-events-auto flex h-14 w-full items-center justify-between rounded-full pl-5 pr-2 transition-all duration-500 ease-out md:h-[60px] md:pl-7 ${
          scrolled ? "glass max-w-[880px]" : "max-w-[1400px] bg-transparent"
        }`}
      >
        <a href="#top" className="relative block h-7 w-[140px] md:w-[160px]" aria-label="W3GENT — back to top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/wordmark-white.svg"
            alt="W3GENT"
            className={`absolute left-0 top-1/2 h-[17px] w-auto -translate-y-1/2 transition-all duration-500 md:h-[19px] ${
              scrolled ? "pointer-events-none -translate-x-2 opacity-0" : "opacity-100"
            }`}
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-colour-on-dark.svg"
            alt=""
            aria-hidden
            className={`absolute left-0 top-1/2 h-6 w-auto -translate-y-1/2 transition-all duration-500 ${
              scrolled ? "opacity-100" : "pointer-events-none translate-x-2 opacity-0"
            }`}
          />
        </a>
        <a href={STUDIO_URL} className="btn-primary h-10 px-5 text-sm md:h-11 md:px-6">
          {CTA_LABEL}
        </a>
      </nav>
    </header>
  );
}
