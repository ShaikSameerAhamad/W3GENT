import Link from "next/link";
import { tileValues, type Tile } from "@/lib/app/analytics.js";
import type { Analytics } from "@/components/app/o2-types";

function TileCard({ id, title, source, t, base }: { id: string; title: string; source: string; t: Tile; base: string | null }) {
  return (
    <section data-testid={id} className="ws-panel flex flex-col gap-2 p-4">
      <h2 className="text-[13px] text-dim">{title}</h2>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-[32px] leading-none font-semibold tracking-[-0.02em] tabular-nums text-ink">{t.value}</span>
        {t.delta ? <span className={`text-xs font-semibold ${t.delta.startsWith("↓") ? "text-warn" : t.delta.startsWith("→") ? "text-dim" : "text-good"}`}>{t.delta}</span> : null}
      </p>
      <p className="text-xs leading-relaxed text-faint">{t.line}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        <span className="text-[11px] text-faint">{source}</span>
        {t.next && base ? (
          <Link href={t.next.href.startsWith("/") ? t.next.href : `${base}/${t.next.href}`} className="ml-auto text-xs text-ember hover:text-[#ffb08f]">
            {t.next.label}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

// Overview's three analytics cards (owner design §7.1), each with its source line and, when the
// number is weak or empty, its next step. `base` is the site area's path; the public dashboard has none.
export default function AnalyticsTiles({ a, base }: { a: Analytics; base: string | null }) {
  const t = tileValues(a);
  return (
    <div className="grid gap-3.5 tab:grid-cols-3">
      <TileCard id="tile-waiting" title="Waiting" source="Through W3GENT" t={t.waiting} base={base} />
      <TileCard id="tile-calls" title={a.days === 1 ? "Calls today" : `Calls · ${a.days} days`} source={t.calls.source ?? "Through W3GENT"} t={t.calls} base={base} />
      <TileCard id="tile-conversion" title="Alert → receipt · 30 days" source="Through W3GENT" t={t.conversion} base={base} />
    </div>
  );
}
