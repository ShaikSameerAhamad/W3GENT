"use client";

export type Step = { kind: string; phase: string; origin?: string; peerOrigin?: string; network?: string; agent?: string; tool?: string; ms?: number; ok?: boolean; error?: string; note?: string };

// The live test's steps exactly as stored: kinds, origins, agent and tool names, timings, errors.
export default function TestTrace({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return (
    <ol data-testid="test-trace" className="max-h-72 space-y-1 overflow-auto rounded-lg border border-divider bg-charcoal p-3 font-mono text-xs">
      {steps.map((s, i) => (
        <li key={i} className={s.ok === false ? "text-vermilion" : "text-muted"}>
          <span className="text-ivory">{s.kind}</span> {s.phase}
          {s.agent ? ` · ${s.agent}` : ""}
          {s.tool ? ` · ${s.tool}` : ""}
          {s.network && !s.agent ? ` · ${s.network}` : ""}
          {s.peerOrigin ? ` → ${s.peerOrigin}` : ""}
          {typeof s.ms === "number" ? ` · ${s.ms} ms` : ""}
          {s.error ? ` · ${s.error}` : ""}
        </li>
      ))}
    </ol>
  );
}
