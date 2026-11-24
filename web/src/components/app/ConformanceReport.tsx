"use client";
import type { Check, CheckStatus } from "@/lib/agentic/conformance.js";

const WORDS: Record<CheckStatus, string> = {
  passed: "passed",
  failed: "failed",
  declared: "declared, not yet seen",
  caller: "the caller's job",
  not_observable: "not observable from outside",
  not_run: "not run yet",
};

// The seven MVP §6 checks for one site, each with its evidence. Text only.
export default function ConformanceReport({ report, title = "Conformance report (MVP §6)" }: { report: { checks: Check[] }; title?: string }) {
  return (
    <section data-testid="conformance-report" className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
      <h2 className="font-semibold">{title}</h2>
      <ol className="space-y-2">
        {report.checks.map((c) => (
          <li key={c.id} data-check={c.id} className="space-y-0.5">
            <p>
              <span className={c.status === "passed" ? "font-medium text-vermilion" : c.status === "failed" ? "font-medium" : "text-muted"} data-testid={`check-${c.id}`}>
                {WORDS[c.status]}
              </span>{" "}
              · {c.title}
            </p>
            <p className="text-xs text-muted">{c.evidence}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
