"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { runLiveTest, createBrowserEngine } from "@/lib/agentic/live-test.js";
import { runCompare, type CompareResult } from "@/lib/agentic/compare.js";
import { limitsLine } from "@/lib/agentic/limits-line.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";

type Site = { id: string; networkUrl: string; networkName: string; origin: string; status: string };
const MAX_QUESTION = 500;

// Compare: the visitor's own question to 2–4 of their sites, answered by each site's own agents
// in this browser, side by side. W3GENT asks before contacting each site and stores no question.
export default function Compare() {
  const ws = useWorkspace();
  const { ask, dialog } = useConsent();
  const [sites, setSites] = useState<Site[] | null | "error">(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<CompareResult[] | null>(null);

  useEffect(() => {
    if (ws.status !== "ready") return;
    fetch("/api/sites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => setSites(Array.isArray(d?.sites) ? d.sites : "error"))
      .catch(() => setSites("error"));
  }, [ws.status]);

  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length < 4 ? [...c, id] : c));

  async function compare() {
    if (!Array.isArray(sites)) return;
    const picked = chosen.map((id) => sites.find((s) => s.id === id)!).filter(Boolean);
    setRunning(true);
    setResults(null);
    const out = await runCompare(
      picked.map((s) => ({ networkUrl: s.networkUrl, name: s.networkName, origin: s.origin })),
      question,
      { ask, runOne: (networkUrl, q) => runLiveTest(networkUrl, { createEngine: createBrowserEngine, ask, question: q, replyMax: 2000 }) },
    );
    setResults(out);
    setRunning(false);
    await fetch("/api/activity/compare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sites: out.length, passed: out.filter((r) => r.outcome === "answered").length }),
    }).catch(() => null);
  }

  const canRun = chosen.length >= 2 && chosen.length <= 4 && question.trim().length > 0 && question.length <= MAX_QUESTION && !running;

  return (
    <div className="space-y-6">
      {dialog}
      <h1 className="text-2xl font-semibold tracking-tight">Compare</h1>
      <p className="text-sm text-muted">
        Ask several sites the same question and see their answers side by side. Each answer comes from that site&apos;s own agents, run in your browser; W3GENT asks before contacting each one and doesn&apos;t store your question.
      </p>
      {ws.status !== "ready" ? <p role="status" className="rounded-lg border border-divider bg-surface p-4 text-sm text-muted">{STATUS_MESSAGES[ws.status]}</p> : null}
      {sites === "error" ? <p role="alert" className="text-sm text-muted">Your sites couldn&apos;t be loaded right now.</p> : null}
      {Array.isArray(sites) && sites.length < 2 ? (
        <p className="text-sm text-muted">
          Import at least two sites in{" "}
          <Link href="/app/discover" className="text-vermilion underline underline-offset-4">
            Discover
          </Link>{" "}
          to compare them.
        </p>
      ) : null}
      {Array.isArray(sites) && sites.length >= 2 ? (
        <section className="space-y-3 rounded-lg border border-divider bg-surface p-4 text-sm">
          <fieldset className="space-y-1">
            <legend className="font-semibold">Choose 2 to 4 sites</legend>
            {sites.map((s) => (
              <label key={s.id} className="flex items-center gap-2">
                <input type="checkbox" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} disabled={!chosen.includes(s.id) && chosen.length >= 4} />
                <span className="font-mono">{s.networkName}</span> <span className="text-xs text-muted">{s.origin}</span>
              </label>
            ))}
          </fieldset>
          <label className="block space-y-1">
            <span className="font-semibold">Your question</span>
            <textarea value={question} onChange={(e) => setQuestion(e.target.value.slice(0, MAX_QUESTION))} rows={3} aria-label="Your question" className="w-full rounded-md border border-divider bg-charcoal px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-vermilion" />
            <span className="text-xs text-muted">
              {question.length} / {MAX_QUESTION}
            </span>
          </label>
          <p data-testid="limits-line" className="w-full text-xs text-muted">{limitsLine()} Each site you compare runs as its own message.</p>
          <button type="button" disabled={!canRun} onClick={() => void compare()} className="rounded-md bg-vermilion px-4 py-2 font-medium text-charcoal disabled:opacity-50">
            {running ? "Comparing…" : "Compare"}
          </button>
        </section>
      ) : null}
      {results ? (
        <section aria-label="Answers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
          {results.map((r) => (
            <article key={r.networkUrl} data-testid="compare-answer" className="space-y-2 rounded-lg border border-divider bg-surface p-4 text-sm">
              <h2 className="font-semibold">{r.name}</h2>
              <p className="break-all font-mono text-xs text-muted">{r.networkUrl}</p>
              {r.outcome === "answered" ? (
                <>
                  <p className="whitespace-pre-wrap">{r.answer}</p>
                  <p className="text-xs text-muted">
                    Answer from {r.name}&apos;s own agents, run in your browser · {(r.ms / 1000).toFixed(1)} s
                  </p>
                </>
              ) : r.outcome === "declined" ? (
                <p className="text-muted">You chose not to contact it.</p>
              ) : (
                <p>
                  No answer: {reasonSentence(r.reason || "unknown")} <span className="font-mono text-xs text-muted">({r.reason})</span>
                </p>
              )}
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}
