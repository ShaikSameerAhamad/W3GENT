import type { Analytics } from "@/components/app/o2-types";
import { IconSignal } from "@/components/shell/icons";

const dayWord = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const source = (s: string) => (s === "w3gent" ? "through W3GENT" : "hook");

// Callers (owner design §7.3): one row per calling site, from daily totals. Groups under 3 calls
// fold into "Other sites"; the total always counts them. Used by Callers and the public dashboard.
export default function CallersTable({ a, limit }: { a: Analytics; limit?: number }) {
  const rows = limit ? a.calls.callers.slice(0, limit) : a.calls.callers;
  if (!a.calls.total)
    return (
      <p className="flex items-center gap-3 rounded-xl bg-well px-4 py-3.5 text-sm text-dim">
        <IconSignal size={18} className="text-faint" />
        No calls yet. Calls through W3GENT show here.
      </p>
    );
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table data-testid="callers-table" className="w-full min-w-[560px] text-left text-sm">
        <thead className="text-xs text-faint">
          <tr>
            <th className="py-2 font-medium">Calling site</th>
            <th className="py-2 font-medium">Actions</th>
            <th className="py-2 text-right font-medium">Calls</th>
            <th className="py-2 text-right font-medium">Confirmed / cancelled / unknown</th>
            <th className="py-2 text-right font-medium">Last seen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {rows.map((c) => {
            const w = c.actions.reduce((s, x) => ({ confirmed: s.confirmed + x.confirmed, cancelled: s.cancelled + x.cancelled, unknown: s.unknown + x.unknown }), { confirmed: 0, cancelled: 0, unknown: 0 });
            const detail = c.source === "w3gent" ? [c.channels.link ? `share link ${c.channels.link}` : "", c.channels.embed ? `embed ${c.channels.embed}` : "", c.channels.alert ? `alert ${c.channels.alert}` : ""].filter(Boolean).join(" · ") : "";
            return (
              <tr key={c.caller}>
                <td className="py-3">
                  <span className="block text-ink">{c.label}</span>
                  <span className="block text-xs text-faint">
                    {source(c.source)}
                    {detail ? ` · ${detail}` : ""}
                  </span>
                </td>
                <td className="py-3 font-mono text-xs text-dim">{c.actions.map((x) => x.actionName).join(", ")}</td>
                <td className="py-3 text-right tabular-nums">{c.calls}</td>
                <td className="py-3 text-right tabular-nums text-dim">{w.confirmed + w.cancelled + w.unknown ? `${w.confirmed} / ${w.cancelled} / ${w.unknown}` : "—"}</td>
                <td className="py-3 text-right text-xs text-faint">{dayWord(c.lastSeen)}</td>
              </tr>
            );
          })}
          {a.calls.other.calls ? (
            <tr>
              <td className="py-3 text-ink">
                Other sites <span className="block text-xs text-faint">{a.calls.other.callers} sites with fewer than 3 calls each</span>
              </td>
              <td />
              <td className="py-3 text-right tabular-nums">{a.calls.other.calls}</td>
              <td />
              <td />
            </tr>
          ) : null}
        </tbody>
        <tfoot>
          <tr className="border-t border-line text-xs text-faint">
            <td className="py-2.5">Total</td>
            <td />
            <td className="py-2.5 text-right tabular-nums text-ink">{a.calls.total}</td>
            <td />
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
