"use client";
import { useEffect, useState } from "react";
import { ago } from "@/components/app/o2-types";

// "6 min ago", refreshed every minute, with the exact time on hover and for screen readers.
export default function RelTime({ at, testId, className = "" }: { at: string | null | undefined; testId?: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (!at) return null;
  const exact = new Date(at);
  return (
    <time dateTime={at} title={`${at.slice(0, 10)} ${exact.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`} data-testid={testId} className={`u-num ${className}`} suppressHydrationWarning>
      {ago(at, now)}
    </time>
  );
}
