"use client";
import { useState } from "react";
import { chartSeries, PALETTE } from "@/lib/app/analytics.js";
import type { Analytics } from "@/components/app/o2-types";

const HEIGHT = 150;

// Calls by site: one stacked bar per day (validated palette, then grey for "Other sites"). Each day
// is a button: hover, focus or tap shows its calls per site.
export default function CallsChart({ a }: { a: Analytics }) {
  const c = chartSeries(a, PALETTE);
  const [pick, setPick] = useState<number>(c.days.length - 1);
  const day = c.days[pick] ?? null;
  const many = c.days.length > 10;
  return (
    <section className="ws-panel p-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="flex-1 text-[15px] font-semibold">Calls by site</h2>
        {c.legend.map((l) => (
          <span key={l.caller} className="inline-flex items-center gap-1.5 text-xs text-dim">
            <span className="size-2.5 rounded-[3px]" style={{ background: l.color }} aria-hidden="true" />
            {l.label}
          </span>
        ))}
      </div>
      {!c.max ? (
        <p className="rounded-xl bg-well px-4 py-8 text-center text-sm text-dim">No calls through W3GENT in this period.</p>
      ) : (
        <div className="relative">
          <div data-testid="calls-chart" className="flex items-end gap-[3px]" style={{ height: HEIGHT }} role="group" aria-label="Calls by day">
            {c.days.map((d, i) => (
              <button
                key={d.day}
                type="button"
                aria-label={`${d.label}: ${d.total} calls`}
                aria-pressed={i === pick}
                onMouseEnter={() => setPick(i)}
                onFocus={() => setPick(i)}
                onClick={() => setPick(i)}
                className="flex h-full min-w-0 flex-1 flex-col-reverse items-stretch rounded-[5px] outline-none focus-visible:ring-2 focus-visible:ring-ember/60"
                style={{ opacity: i === pick ? 1 : 0.72 }}
              >
                {d.parts.map((p, j) => (
                  <span key={p.caller} style={{ height: `${(p.n / c.max) * (HEIGHT - 4)}px`, background: p.color, borderRadius: j === d.parts.length - 1 ? "4px 4px 0 0" : 0 }} className="block w-full" />
                ))}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex gap-[3px] text-[10px] text-faint" aria-hidden="true">
            {c.days.map((d, i) => (
              <span key={d.day} className="min-w-0 flex-1 truncate text-center">
                {!many || i % 5 === 0 || i === c.days.length - 1 ? d.label : ""}
              </span>
            ))}
          </div>
          {day ? (
            <div data-testid="chart-tip" role="status" className="mt-3 rounded-xl border border-line bg-well px-3.5 py-2.5 text-xs">
              <p className="font-medium text-ink">
                {day.label} · {day.total} calls
              </p>
              {day.parts.map((p) => (
                <p key={p.caller} className="flex items-center gap-2 text-dim">
                  <span className="size-2 rounded-[2px]" style={{ background: p.color }} aria-hidden="true" />
                  <span className="flex-1">{p.label}</span>
                  <span className="tabular-nums">{p.n}</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
