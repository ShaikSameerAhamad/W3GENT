"use client";
import type { ReactNode } from "react";
import type { Presented, PresentedRow } from "@/lib/agentic/present-result.js";

// A site's answer as facts and a table. `action` adds a button to each usable row (Book).
export default function ResultView({ shown, action }: { shown: Presented; action?: (row: PresentedRow) => ReactNode }) {
  if (shown.empty) return <p className="text-sm text-muted">Nothing to show right now.</p>;
  return (
    <div className="space-y-2" data-testid="result-view">
      {shown.facts.length ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {shown.facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="break-words font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {shown.table ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              {shown.table.columns.map((c) => (
                <th key={c} className="py-1 pr-3 font-normal">
                  {c}
                </th>
              ))}
              {action ? <th className="py-1" aria-label="Actions" /> : null}
            </tr>
          </thead>
          <tbody>
            {shown.table.rows.map((r, i) => (
              <tr key={i} className={`border-t border-line ${r.enabled ? "" : "text-muted"}`}>
                {r.cells.map((c, j) => (
                  <td key={j} className="py-1.5 pr-3">
                    {c}
                  </td>
                ))}
                {action ? <td className="py-1 text-right">{r.enabled ? action(r) : null}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {shown.note ? <p className="text-xs text-muted">{shown.note}</p> : null}
    </div>
  );
}
