"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiJson, type Capability } from "@/components/app/reuse";
import Skeleton from "@/components/app/Skeleton";
import { IconCheck } from "@/components/shell/icons";
import { buildKit, zipStored, type KitChoices } from "@/lib/app/kit/index.js";
import { reasonSentence } from "@/components/app/importSite";

type KitSite = { id: string; origin: string; networkUrl: string; networkName: string; networkHash: string; verified: boolean; snapshot?: unknown };
type Kit = { madeAt: string | null; changed: boolean; verified: boolean; key: string | null; lastReportAt: string | null };
type Feed = { items: number; keys: string[]; numericFields: string[] };
type Reuse = "none" | "read" | "write";

const post = (path: string, body: unknown = {}) => apiJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const FEED_WORDS: Record<string, string> = {
  off_origin: "The feed has to be on your site's own address.",
  not_a_feed: "That file isn't a list of items W3GENT can watch.",
  not_found: "There's nothing at that address (404).",
  too_large: "That feed is larger than 256 KB.",
  redirects: "That address redirects. Give the feed's final address.",
  rate_limited: "You've checked many feeds today. Try again tomorrow.",
};
const field = "w-full rounded-lg border border-line bg-well px-3 py-2 text-sm text-ink";

// The Export kit (owner design §10): built here in the browser, shown file by file.
export default function KitPanel({ site, caps }: { site: KitSite; caps: Capability[] }) {
  const [kit, setKit] = useState<Kit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [path, setPath] = useState("skill/SKILL.md");
  const [copied, setCopied] = useState(false);
  const [reuse, setReuse] = useState<Record<string, Reuse>>({});
  const [watchAction, setWatchAction] = useState("");
  const [feedUrl, setFeedUrl] = useState("");
  const [feed, setFeed] = useState<Feed | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [itemKey, setItemKey] = useState("");
  const [fields, setFields] = useState<string[]>([]);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const section = useRef<HTMLElement | null>(null);

  const load = useCallback(async () => {
    const r = await apiJson(`/api/sites/${site.id}/kit`);
    if (!r.ok) return setError("W3GENT couldn't load your kit. Try again in a moment.");
    setKit(r.data as unknown as Kit);
  }, [site.id]);
  useEffect(() => {
    void load();
  }, [load, site.verified]);
  useEffect(() => {
    if (location.hash === "#kit") section.current?.scrollIntoView({ block: "start" });
  }, [kit === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const make = async (body: { replaceKey?: boolean; downloaded?: boolean } = {}) => {
    setError(null);
    const r = await post(`/api/sites/${site.id}/kit`, body);
    if (!r.ok) {
      setError("The kit wasn't made. Try again in a moment.");
      return null;
    }
    const next = r.data as unknown as Kit;
    setKit(next);
    return next;
  };

  const choices: KitChoices = useMemo(
    () => ({ reuse, watch: watchAction && feed && itemKey && fields.length ? { actionName: watchAction, feedUrl, itemKey, fields } : null }),
    [reuse, watchAction, feed, feedUrl, itemKey, fields],
  );
  const files = useMemo(
    () => (kit?.madeAt ? buildKit({ site, caps, key: kit.key, date: new Date().toISOString().slice(0, 10), declaration: choices }).files : []),
    [kit?.madeAt, kit?.key, site, caps, choices],
  );
  const declaration = files.find((f) => f.path === "w3gent.json")?.text ?? null;

  // w3gent.json is checked by the same parser W3GENT uses, before it can be copied or downloaded.
  useEffect(() => {
    if (!declaration) return;
    let stale = false;
    setChecking(true);
    void (async () => {
      const r = await post(`/api/sites/${site.id}/kit/validate`, { declaration: JSON.parse(declaration) });
      if (stale) return;
      setChecking(false);
      setInvalid(r.ok && r.data?.ok ? null : r.data?.reason ? reasonSentence(String(r.data.reason)) : "W3GENT couldn't check it just now.");
    })();
    return () => {
      stale = true;
    };
  }, [declaration, site.id]);

  const checkFeed = async () => {
    setFeed(null);
    setFeedError(null);
    const r = await post(`/api/sites/${site.id}/kit/feed`, { url: feedUrl });
    if (!r.data?.ok) return setFeedError(FEED_WORDS[String(r.data?.reason)] ?? "W3GENT couldn't read that feed.");
    const f = r.data as unknown as Feed;
    setFeed(f);
    setItemKey(f.keys[0] ?? "");
    setFields([]);
  };

  const shown = files.find((f) => f.path === path) ?? files[0];
  const blocked = (p: string) => p === "w3gent.json" && (checking || invalid !== null);
  const copy = async () => {
    if (!shown) return;
    await navigator.clipboard.writeText(shown.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const download = async () => {
    // Recorded first: if this gives a verified site its key, the zip carries the hook too.
    const next = await make({ downloaded: true });
    if (!next) return;
    const zip = zipStored(buildKit({ site, caps, key: next.key, date: new Date().toISOString().slice(0, 10), declaration: choices }).files);
    const url = URL.createObjectURL(new Blob([zip], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${site.networkName}-w3gent-kit.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const reads = caps.filter((c) => c.effect === "read");

  return (
    <section ref={section} id="kit" className="ws-panel scroll-mt-4 space-y-4 p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="text-[15px] font-semibold">Export kit</h2>
          <p className="text-sm text-dim">Your shared actions as files for coding agents, browser agents, MCP clients and W3GENT.</p>
        </div>
        {kit && !kit.madeAt ? (
          <button type="button" className="ws-btn" onClick={() => void make()}>
            Make the kit
          </button>
        ) : null}
        {files.length ? (
          <button type="button" className="ws-btn" disabled={checking || invalid !== null} onClick={() => void download()}>
            Download kit (.zip)
          </button>
        ) : null}
      </div>
      {error ? <p role="alert" className="text-sm text-warn">{error}</p> : null}
      {!kit && !error ? <Skeleton lines={3} /> : null}
      {kit && !kit.madeAt && !caps.length ? <p className="text-sm text-dim">No shared actions read yet. Read this site&apos;s actions above first; a kit made now will say there are none.</p> : null}
      {kit?.changed ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-warn/[0.08] px-4 py-3 text-sm text-warn">
          <span className="flex-1">Your actions changed since you made the kit</span>
          <button type="button" className="ws-ghost" onClick={() => void make()}>
            Make it again
          </button>
        </div>
      ) : null}

      {files.length ? (
        <>
          <div className="rounded-xl bg-well px-4 py-3 text-sm">
            {kit?.key ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex-1 basis-60 text-dim">
                  <span className="text-ink">Call hook:</span> {kit.lastReportAt ? `last report ${new Date(kit.lastReportAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : "no report yet. Add the files in bridge/ to your site."}
                </p>
                <button type="button" className="ws-ghost" onClick={() => confirm("Replace the key? The installed hook stops counting until you publish the new file.") && void make({ replaceKey: true })}>
                  Replace key
                </button>
              </div>
            ) : kit?.verified ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex-1 basis-60 text-dim">
                  <span className="text-ink">Call hook:</span> your site is verified. Add the hook to see every site that calls you.
                </p>
                <button type="button" className="ws-ghost" onClick={() => void make()}>
                  Add the call hook
                </button>
              </div>
            ) : (
              <p className="text-dim">
                <span className="text-ink">Call hook:</span> it carries your site&apos;s report key, so it needs a verified site.{" "}
                <Link href={`/app/s/${site.id}/health#verify`} className="text-ember underline underline-offset-4">
                  Verify first
                </Link>
              </p>
            )}
          </div>

          <details className="rounded-xl border border-line px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-ink">Choose what w3gent.json allows</summary>
            <div className="mt-3 space-y-3">
              {caps.map((c) => (
                <label key={c.actionName} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 basis-40 break-all font-mono text-xs text-dim">{c.actionName}</span>
                  <select aria-label={`Reuse for ${c.actionName}`} className={field + " !w-auto"} value={reuse[c.actionName] ?? (c.effect === "read" ? "read" : "none")} onChange={(e) => setReuse((r) => ({ ...r, [c.actionName]: e.target.value as Reuse }))}>
                    <option value="none">Not reusable</option>
                    <option value="read">Reusable: read</option>
                    {c.effect !== "read" ? <option value="write">Reusable: write</option> : null}
                  </select>
                </label>
              ))}
              {reads.length ? (
                <div className="space-y-2 border-t border-line pt-3">
                  <p className="text-dim">Let people watch a read: give the public feed behind it.</p>
                  <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                    <select aria-label="Watchable action" className={field} value={watchAction} onChange={(e) => setWatchAction(e.target.value)}>
                      <option value="">No watch</option>
                      {reads.map((c) => (
                        <option key={c.actionName} value={c.actionName}>
                          {c.actionName}
                        </option>
                      ))}
                    </select>
                    <input aria-label="Feed address" className={field} placeholder={`${site.origin}/feed.json`} value={feedUrl} onChange={(e) => (setFeedUrl(e.target.value), setFeed(null))} />
                    <button type="button" className="ws-ghost" disabled={!watchAction || !feedUrl} onClick={() => void checkFeed()}>
                      Check feed
                    </button>
                  </div>
                  {feedError ? <p role="alert" className="text-warn">{feedError}</p> : null}
                  {feed ? (
                    feed.keys.length && feed.numericFields.length ? (
                      <div className="space-y-2">
                        <p className="text-xs text-faint">{feed.items} items found. Pick the key and the numbers people may watch.</p>
                        <label className="flex items-center gap-2">
                          <span className="text-dim">Item key</span>
                          <select aria-label="Item key" className={field + " !w-auto"} value={itemKey} onChange={(e) => setItemKey(e.target.value)}>
                            {feed.keys.map((k) => (
                              <option key={k}>{k}</option>
                            ))}
                          </select>
                        </label>
                        <div className="flex flex-wrap gap-3">
                          {feed.numericFields.map((n) => (
                            <label key={n} className="flex items-center gap-1.5 font-mono text-xs">
                              <input type="checkbox" checked={fields.includes(n)} onChange={(e) => setFields((f) => (e.target.checked ? [...f, n] : f.filter((x) => x !== n)))} />
                              {n}
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-warn">A watch needs a text field that names each item and at least one number.</p>
                    )
                  ) : null}
                </div>
              ) : null}
            </div>
          </details>

          <div className="space-y-2">
            <div role="tablist" aria-label="Kit files" className="flex flex-wrap gap-1.5">
              {files.map((f) => (
                <button key={f.path} type="button" role="tab" aria-selected={shown?.path === f.path} onClick={() => setPath(f.path)} className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${shown?.path === f.path ? "border-ember/50 bg-ember/10 text-ink" : "border-line text-dim hover:text-ink"}`}>
                  {f.path}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <p className="min-w-0 flex-1 text-xs text-faint">{shown?.path === "w3gent.json" ? (checking ? "Checking…" : invalid ? `Not valid yet: ${invalid}` : "Valid. Publish it at /.well-known/w3gent.json.") : ""}</p>
              <button type="button" className="ws-ghost" disabled={!shown || blocked(shown.path)} onClick={() => void copy()}>
                {copied ? (
                  <span className="flex items-center gap-1.5">
                    <IconCheck size={12} /> Copied
                  </span>
                ) : (
                  "Copy"
                )}
              </button>
            </div>
            <pre data-testid="kit-file" tabIndex={0} className="max-h-96 overflow-auto rounded-xl border border-line bg-well p-4 font-mono text-[11px] leading-relaxed text-dim">
              {shown?.text}
            </pre>
          </div>
        </>
      ) : null}
    </section>
  );
}
