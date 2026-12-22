"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useConsent } from "@/components/app/useConsent";
import { useChangeReview } from "@/components/app/ChangeReview";
import { useWorkspace, STATUS_MESSAGES } from "@/components/app/useWorkspace";
import { apiJson, type Capability } from "@/components/app/reuse";
import { importSite, reasonSentence as importReason } from "@/components/app/importSite";
import { useSites } from "@/components/shell/useSites";
import { runLiveTest, createBrowserEngine } from "@/lib/agentic/live-test.js";
import { runCompare, type CompareResult } from "@/lib/agentic/compare.js";
import { limitsLine } from "@/lib/agentic/limits-line.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { previewFeed, type WatchDecl } from "@/lib/agentic/watch-preview.js";
import { prepareSite } from "@/components/wait/SentenceBuilder";
import { pickFields, compareRows, type Pick } from "@/lib/app/compare-rows.js";
import { categoryOf, differentJobs } from "@/lib/app/compare-fit.js";
import { siteDisplayName } from "@/lib/app/site-name.js";
import { waitExamples, pairWaitHref } from "@/lib/app/wait.js";
import { PageHead, SectionHead } from "@/components/ui/Panel";
import { Button, ButtonLink } from "@/components/ui/Button";
import Skeleton from "@/components/app/Skeleton";
import { LoadError } from "@/components/ui/Empty";
import { IconClose } from "@/components/shell/icons";

const MAX_QUESTION = 500;
const EX = waitExamples({ shop: process.env.NEXT_PUBLIC_DEMO_SHOP, repair: process.env.NEXT_PUBLIC_DEMO_REPAIR });
const PAIR = [EX.find((x) => x.id === "part")!, EX.find((x) => x.id === "slot")!];
const watchable = (c: Capability) => Boolean(c.watch) && c.basis === "declared" && c.effect === "read";
type Feed = { items: { key: string; values: Record<string, number | string | boolean> }[]; top: Record<string, unknown> } | { error: string };

// Compare: your own question to 2–4 of your sites, answered by each site's own agents in this
// browser, side by side. W3GENT asks before contacting each site and stores no question.
export default function Compare() {
  const ws = useWorkspace();
  const { sites, failed, reload } = useSites();
  const { ask, dialog } = useConsent();
  const { review, dialog: changeDialog } = useChangeReview();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [question, setQuestion] = useState("");
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<CompareResult[] | null>(null);
  const [caps, setCaps] = useState<Capability[]>([]);
  const [feeds, setFeeds] = useState<Record<string, Feed>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<string | null>(null);
  // Owner-set categories from W3GENT's open index: Compare says when the picked sites do different jobs.
  const [index, setIndex] = useState<{ url: string; category?: string | null }[] | null>(null);
  useEffect(() => {
    void fetch("/index.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setIndex(Array.isArray(d?.entries) ? d.entries : null))
      .catch(() => setIndex(null));
  }, []);

  useEffect(() => {
    if (ws.status !== "ready") return;
    void apiJson("/api/capabilities").then((r) => setCaps(((r.data?.capabilities as Capability[]) ?? []).filter(watchable)));
  }, [ws.status, sites]);
  // Start with the first two sites chosen; the person adds or removes from there.
  useEffect(() => {
    if (sites && chosen === null) setChosen(sites.slice(0, 2).map((s) => s.id));
  }, [sites, chosen]);

  const list = sites ?? [];
  const picks = (chosen ?? []).map((id) => list.find((s) => s.id === id)!).filter(Boolean);
  const capOf = (siteId: string) => caps.find((c) => c.siteId === siteId) ?? null;
  // Whether each site declares a live feed, read by W3GENT's server from its public file (true/false),
  // so a site whose actions this browser hasn't read yet isn't called feedless.
  const [declares, setDeclares] = useState<Record<string, boolean | "unknown">>({});
  const origins = (chosen ?? []).map((id) => list.find((s) => s.id === id)?.origin ?? "").join("|");
  useEffect(() => {
    for (const s of picks) {
      if (s.id in declares) continue;
      void fetch("/api/public/watchable?origin=" + encodeURIComponent(s.origin))
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setDeclares((m) => ({ ...m, [s.id]: d?.ok ? Boolean(d.feeds?.length) : "unknown" })))
        .catch(() => setDeclares((m) => ({ ...m, [s.id]: "unknown" })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origins]);
  const hasFeed = (siteId: string) => Boolean(capOf(siteId)) || declares[siteId] === true;

  async function addExamples() {
    for (const x of PAIR) {
      if (list.some((s) => s.origin === x.provider)) continue;
      setAdding(x.who);
      const r = await importSite(x.provider + "/", { ask, source: "url", review }).catch(() => ({ ok: false as const, reason: "unknown" }));
      if (!r.ok) {
        setAdding(`${x.who}: ${importReason(r.reason)}`);
        return;
      }
    }
    setAdding(null);
    await reload();
    setChosen(null);
  }

  async function loadFeed(siteId: string) {
    let cap = capOf(siteId);
    if (!cap) {
      // Read the site's actions first (the same consent as anywhere else), then its feed.
      const site = list.find((x) => x.id === siteId);
      const got = site ? await prepareSite(site.origin, ask, review) : { problem: "" };
      if ("problem" in got) return setFeeds((f) => ({ ...f, [siteId]: { error: got.problem || "Couldn't read its live data just now." } }));
      cap = got;
      setCaps((c) => [...c.filter((x) => x.id !== got.id), got]);
    }
    const r = await previewFeed(cap.watch as unknown as WatchDecl, { ask });
    setFeeds((f) => ({ ...f, [siteId]: r.ok ? { items: r.items, top: r.top } : { error: r.reason === "consent_denied" ? "You chose not to contact it." : "Couldn't read its live data just now." } }));
  }

  async function compare() {
    setRunning(true);
    setResults(null);
    const out = await runCompare(
      picks.map((s) => ({ networkUrl: s.networkUrl, name: siteDisplayName(s), origin: s.origin })),
      question,
      { ask, runOne: (networkUrl, q) => runLiveTest(networkUrl, { createEngine: createBrowserEngine, ask, question: q, replyMax: 2000, deadlineMs: 90000 }) },
    );
    setResults(out);
    setRunning(false);
    await fetch("/api/activity/compare", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sites: out.length, passed: out.filter((r) => r.outcome === "answered").length }),
    }).catch(() => null);
  }

  // Price and When rows come only from items picked from the sites' own feeds.
  const rows = useMemo(() => {
    const ps: Pick[] = [];
    for (const s of picks) {
      const f = feeds[s.id];
      const key = picked[s.id];
      if (!f || "error" in f || !key) continue;
      const item = f.items.find((i) => i.key === key);
      const cap = capOf(s.id);
      if (!item || !cap) continue;
      const top = f.top as { updatedAt?: unknown; generated_at?: unknown };
      ps.push({ siteName: siteDisplayName(s), item: key, fields: pickFields(item.values, cap.watch as never, f.top), sourceTime: typeof top.updatedAt === "string" ? top.updatedAt : typeof top.generated_at === "string" ? top.generated_at : null });
    }
    return ps.length ? { ps, ...compareRows(ps) } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feeds, picked, chosen, caps]);

  const mismatch = differentJobs(picks.map((s) => ({ name: siteDisplayName(s), category: categoryOf(index, s.origin) })));
  const canRun = picks.length >= 2 && picks.length <= 4 && question.trim().length > 0 && question.length <= MAX_QUESTION && !running;
  // Known only once W3GENT's server has answered for both sites.
  const pairHref = pairWaitHref(picks.map((s) => s.origin));
  const pairCaps = picks.length === 2 && picks.every((s) => hasFeed(s.id) || declares[s.id] === false) ? picks.map((s) => hasFeed(s.id)) : null;

  return (
    <div>
      {dialog}
      {changeDialog}
      <PageHead title="Compare" meta="Choosing between sites that offer the same service? Ask them one question and see their answers side by side. Each answer comes from that site's own agents, run in your browser; W3GENT doesn't store your question." />
      {ws.status !== "ready" ? <p role="status" className="u-pn u-pad mb-4 text-sm text-dim">{STATUS_MESSAGES[ws.status]}</p> : null}
      {sites === null ? (
        <Skeleton shape="rows" count={2} />
      ) : failed ? (
        <LoadError what="your sites" onRetry={() => void reload()} />
      ) : list.length < 2 ? (
        <div className="u-pn u-pad space-y-3" data-testid="compare-empty">
          <p className="font-medium">Compare needs at least two of your sites.</p>
          <p className="text-[13px] text-dim">
            You have {list.length === 0 ? "none" : "one"} yet. Add {PAIR[0].who} and {PAIR[1].who}, two real shops that work together, or find sites on Discover. W3GENT asks before it contacts each one.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={adding !== null && !adding.includes(":")} onClick={() => void addExamples()}>
              {adding && !adding.includes(":") ? `Adding ${adding}…` : `Add ${PAIR[0].who} and ${PAIR[1].who}`}
            </Button>
            <ButtonLink href="/app/discover">Open Discover</ButtonLink>
          </div>
          {adding?.includes(":") ? (
            <p role="alert" className="text-[13px] text-warn">
              {adding}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="u-pn u-pad space-y-4">
            <label className="block">
              <span className="u-label">Your question</span>
              <textarea value={question} onChange={(e) => setQuestion(e.target.value.slice(0, MAX_QUESTION))} rows={3} aria-label="Your question" placeholder="Do you have a Zorvane 7A battery in stock, and at what price?" className="u-in !h-auto py-2" />
              <span className="mt-1 block text-right text-xs text-faint">
                {question.length} / {MAX_QUESTION}
              </span>
            </label>
            <div>
              <span className="u-label">Sites (2 to 4)</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Sites to compare">
                {picks.map((s) => (
                  <span key={s.id} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line2 bg-raised pr-1 pl-2.5 text-[13px]">
                    {siteDisplayName(s)}
                    <button type="button" aria-label={`Remove ${siteDisplayName(s)}`} onClick={() => setChosen((c) => (c ?? []).filter((x) => x !== s.id))} className="grid size-6 place-items-center rounded text-faint hover:bg-hover hover:text-ink">
                      <IconClose size={13} />
                    </button>
                  </span>
                ))}
                {picks.length < 4
                  ? list
                      .filter((s) => !(chosen ?? []).includes(s.id))
                      .map((s) => (
                        <button key={s.id} type="button" onClick={() => setChosen((c) => [...(c ?? []), s.id])} className="inline-flex h-8 items-center rounded-lg border border-dashed border-line2 px-2.5 text-[13px] text-dim hover:text-ink">
                          + {siteDisplayName(s)}
                        </button>
                      ))
                  : null}
              </div>
            </div>
            {mismatch ? (
              <p role="note" data-testid="compare-mismatch" className="u-callout px-4 py-3 text-[13.5px]">
                {mismatch} Compare works best for sites that offer the same service, such as two parts shops.
                {pairHref ? (
                  <>
                    {" "}
                    To use these together,{" "}
                    <Link href={pairHref} className="underline underline-offset-4">
                      start a two-site wait
                    </Link>{" "}
                    or{" "}
                    <Link href="/app/tour" className="underline underline-offset-4">
                      take the guided tour
                    </Link>
                    .
                  </>
                ) : null}
              </p>
            ) : null}
            <p data-testid="limits-line" className="text-xs text-faint">
              {limitsLine()} Each site you compare runs as its own message.
            </p>
            <Button variant="primary" disabled={!canRun} onClick={() => void compare()}>
              {running ? "Comparing…" : "Compare"}
            </Button>
          </div>

          {results ? (
            <section aria-label="Answers" className="mt-6 grid gap-3 tab:grid-cols-2 desk:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
              {results.map((r) => (
                <article key={r.networkUrl} data-testid="compare-answer" className="u-pn flex flex-col gap-2 p-4 text-[13.5px]">
                  <h2 className="font-semibold">{r.name}</h2>
                  <p className="u-mono truncate text-[11.5px] text-faint">{r.networkUrl}</p>
                  {r.outcome === "answered" ? (
                    <>
                      <p className="whitespace-pre-wrap">{r.answer}</p>
                      <p className="mt-auto text-xs text-faint">
                        Answer from {r.name}&apos;s own agents, run in your browser · {(r.ms / 1000).toFixed(1)} s
                      </p>
                    </>
                  ) : r.outcome === "declined" ? (
                    <p className="text-dim">You chose not to contact it.</p>
                  ) : (
                    <p>
                      No answer: {reasonSentence(r.reason || "unknown")} <span className="u-mono text-xs text-faint">({r.reason})</span>
                    </p>
                  )}
                </article>
              ))}
            </section>
          ) : null}

          {picks.some((s) => hasFeed(s.id)) ? (
            <section className="mt-8">
              <SectionHead title="Live data from their feeds" />
              <div className="u-pn u-rows">
                {picks.map((s) => {
                  const cap = capOf(s.id);
                  const f = feeds[s.id];
                  return (
                    <div key={s.id} className="u-r flex-wrap">
                      <span className="w-40 shrink-0 font-medium">{siteDisplayName(s)}</span>
                      {!cap && declares[s.id] !== true ? (
                        <span className="text-[13px] text-faint">{declares[s.id] === false ? "Publishes no live feed." : "—"}</span>
                      ) : !f ? (
                        <Button size="sm" onClick={() => void loadFeed(s.id)}>
                          Pick an item
                        </Button>
                      ) : "error" in f ? (
                        <span className="text-[13px] text-warn">{f.error}</span>
                      ) : (
                        <select aria-label={`Item from ${siteDisplayName(s)}`} className="u-in !h-8 !w-auto max-w-full" value={picked[s.id] ?? ""} onChange={(e) => setPicked((p) => ({ ...p, [s.id]: e.target.value }))}>
                          <option value="">Choose an item</option>
                          {f.items.map((i) => (
                            <option key={i.key} value={i.key}>
                              {i.key}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              {rows && !rows.price.some(Boolean) && !rows.when.some(Boolean) ? (
                <p className="mt-3 text-[13px] text-faint" data-testid="compare-no-rows">
                  {rows.ps.map((p) => `${p.siteName}'s feed gives no price or time for ${p.item}.`).join(" ")}
                </p>
              ) : null}
              {rows && (rows.price.some(Boolean) || rows.when.some(Boolean)) ? (
                <table className="u-pn mt-3 w-full overflow-hidden text-[13.5px]" data-testid="compare-rows">
                  <thead>
                    <tr className="text-left text-xs text-faint">
                      <th className="px-4 py-2 font-medium"> </th>
                      {rows.ps.map((p) => (
                        <th key={p.siteName} className="px-4 py-2 font-medium">
                          {p.siteName} · {p.item}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.price.some(Boolean) ? (
                      <tr className="border-t border-line">
                        <th className="px-4 py-2.5 text-left font-medium text-dim">Price</th>
                        {rows.price.map((v, i) => (
                          <td key={i} className="u-num px-4 py-2.5">
                            {v ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                    {rows.when.some(Boolean) ? (
                      <tr className="border-t border-line">
                        <th className="px-4 py-2.5 text-left font-medium text-dim">When</th>
                        {rows.when.map((v, i) => (
                          <td key={i} className="px-4 py-2.5">
                            {v ?? "—"}
                          </td>
                        ))}
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              ) : null}
              {rows?.together ? (
                <p className="u-callout mt-3 px-4 py-3 text-[13.5px]" data-testid="compare-together">
                  Together: <b>{rows.together.total}</b>, done {rows.together.doneBy}.{" "}
                  {pairHref ? (
                    <Link href={pairHref} className="underline underline-offset-4">
                      Plan it as one two-site wait
                    </Link>
                  ) : null}
                </p>
              ) : null}
            </section>
          ) : null}

          {pairCaps ? (
            <section className="mt-8" data-testid="pair-check">
              <SectionHead title="Can these two work together?" />
              <p className="u-pn u-pad text-[13.5px] text-dim">
                {pairCaps.every(Boolean) ? (
                  <>
                    {pairHref ? (
                      <>
                        Yes: both publish live data W3GENT can wait on, so one wait can watch both and alert you when both are true.{" "}
                        <Link href={pairHref} className="text-ink underline underline-offset-4">
                          Start a two-site wait
                        </Link>
                      </>
                    ) : (
                      "Both publish live data W3GENT can wait on, so you can start a wait on each. One wait that watches both is available today for VoltParts and Mendwell only."
                    )}
                  </>
                ) : (
                  `Not as one wait: ${picks.filter((s) => !hasFeed(s.id)).map((s) => siteDisplayName(s)).join(" and ")} ${pairCaps.filter((c) => !c).length > 1 ? "publish" : "publishes"} no live data W3GENT can wait on.`
                )}
              </p>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
