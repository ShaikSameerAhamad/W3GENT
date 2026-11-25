// Compare: one visitor question to 2–4 sites, each run in this browser by its own agents after the
// consent card, one at a time. A declined site is never contacted; the others still run. Nothing
// about the question is stored.
export const COMPARE_PURPOSE = "ask its agents your question in your browser";
const MAX_ANSWER = 2000;

export async function runCompare(sites, question, { ask, runOne }) {
  if (!Array.isArray(sites) || sites.length < 2 || sites.length > 4) throw new Error("Choose 2 to 4 sites to compare.");
  const q = String(question ?? "").trim();
  if (!q || q.length > 500) throw new Error("Ask a question of 1 to 500 characters.");
  const results = [];
  for (const site of sites) {
    const started = Date.now();
    const base = { networkUrl: site.networkUrl, name: site.name };
    if (!(await ask(site.origin, COMPARE_PURPOSE))) {
      results.push({ ...base, outcome: "declined", answer: null, reason: null, ms: 0 });
      continue;
    }
    const r = await runOne(site.networkUrl, q);
    const answered = r?.outcome === "passed";
    results.push({
      ...base,
      outcome: answered ? "answered" : "failed",
      answer: answered && typeof r.reply === "string" ? r.reply.slice(0, MAX_ANSWER) : null,
      reason: answered ? null : r?.reason || "unknown",
      ms: Date.now() - started,
    });
  }
  return results;
}
