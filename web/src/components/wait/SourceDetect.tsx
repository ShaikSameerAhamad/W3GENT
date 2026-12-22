"use client";
// New wait's "Product or site" box: paste anything, W3GENT's server says what it is. The Try
// chips are the real example items (their addresses come from the build, nothing typed in).
import Link from "next/link";
import { useState } from "react";
import { detectSource, type Detected } from "@/lib/app/source-detect.js";
import { EXAMPLES } from "@/lib/app/wait.js";
import { Button } from "@/components/ui/Button";

export type Source = { kind: "pick"; id: string } | { kind: "pair" } | { kind: "site"; origin: string; name: string; fields?: string[]; every?: number } | { kind: "woo"; url: string; name: string };

const TRY = [...EXAMPLES.filter((x) => !x.hidden).map((x) => ({ key: x.id, label: x.id === "part" ? `${x.title.replace(/ back in stock$/, "")}` : `${x.who} repair slot` })), { key: "pair", label: "Part and slot together" }];
const EVERY: Record<number, string> = { 60: "every minute", 300: "every 5 minutes", 900: "every 15 minutes", 3600: "every hour" };
const host = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
};

// What the line under the box says about the chosen source.
export function sourceLine(s: Source | null): { ok: string; more: string } | null {
  if (!s) return null;
  if (s.kind === "pair") return { ok: "Two sites, one alert", more: "checked as often as both sites allow" };
  if (s.kind === "woo") return { ok: "WooCommerce product found", more: "no W3GENT files, read from public product data · checked every 15 minutes or hourly" };
  if (s.kind === "site") return { ok: `${s.name} publishes live ${s.fields?.length ? s.fields.map((f) => f.replace(/_/g, " ")).join(" and ") : "data"}`, more: s.every ? `checked ${EVERY[s.every] ?? "regularly"}` : "checked by W3GENT's server" };
  const x = EXAMPLES.find((e) => e.id === s.id);
  return x ? { ok: `${x.who} publishes live ${x.field === "stock" ? "stock" : "repair slots"}`, more: "checked every minute" } : null;
}

export default function SourceDetect({ source, onSource }: { source: Source | null; onSource: (s: Source) => void }) {
  const [address, setAddress] = useState("");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<Extract<Detected, { kind: "none" }>["reason"] | null>(null);
  const line = problem ? null : sourceLine(source);

  async function look() {
    setLooking(true);
    setProblem(null);
    const d = await detectSource(address);
    setLooking(false);
    if (d.kind === "none") return setProblem(d.reason);
    if (d.kind === "feed") {
      // A real example item pasted by its own address opens that example.
      const x = EXAMPLES.find((e) => e.provider === d.provider.origin && !e.hidden && address.includes(e.item ?? "\u0000"));
      const fields = [...new Set(d.feeds.flatMap((f) => f.fields))];
      const every = Math.min(...d.feeds.flatMap((f) => f.cadences));
      return onSource(x ? { kind: "pick", id: x.id } : { kind: "site", origin: d.provider.origin, name: d.provider.name, fields, every: Number.isFinite(every) ? every : undefined });
    }
    onSource({ kind: "woo", url: d.url, name: String((d.product as { itemName?: string }).itemName ?? host(d.url)) });
  }

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void look();
        }}
      >
        <label htmlFor="wait-site" className="u-label">
          Product or site
        </label>
        <div className="flex gap-2">
          <input id="wait-site" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Paste a product page or a site address" autoComplete="url" className="u-in !h-10 min-w-0 flex-1 text-[14px]" />
          <Button type="submit" className="!h-10" disabled={looking || !address.trim()}>
            {looking ? "Looking…" : "Look"}
          </Button>
        </div>
      </form>
      <div className="mt-2 min-h-5 text-[13px] leading-5" aria-live="polite">
        {line ? (
          <p data-testid="source-line">
            <span className="u-st" data-tone="ok">
              {line.ok}
            </span>{" "}
            <span className="text-faint">· {line.more}</span>
          </p>
        ) : null}
        {problem === "address" ? (
          <p role="alert" className="text-warn">
            That doesn&apos;t look like a site address.
          </p>
        ) : null}
        {problem === "unavailable" ? (
          <p role="alert" className="text-warn">
            Couldn&apos;t check that site just now. Try again in a moment.
          </p>
        ) : null}
        {problem === "not_watchable" ? (
          <p role="alert">
            This site doesn&apos;t publish data we can watch yet, and it isn&apos;t a WooCommerce product page. Send its owner{" "}
            <Link href="/watchable" className="underline underline-offset-4">
              this page
            </Link>{" "}
            so they can add it in a few minutes.
          </p>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Try">
        <span className="mr-1 text-xs text-faint">Try</span>
        {TRY.map((t) => {
          const on = source?.kind === "pair" ? t.key === "pair" : source?.kind === "pick" && source.id === t.key;
          return (
            <button key={t.key} type="button" data-testid={`try-${t.key}`} aria-pressed={on} onClick={() => onSource(t.key === "pair" ? { kind: "pair" } : { kind: "pick", id: t.key })} className={`u-tag !h-[26px] !px-2.5 !leading-6 ${on ? "!border-[#4a505c] !text-ink" : "hover:!text-ink"}`}>
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
