"use client";
// "Make your site watchable": test what a site publishes, and write its watch declaration. No
// account; W3GENT's server reads only public files and never sends a feed's values back.
import Link from "next/link";
import { useState } from "react";
import PublicShell from "@/components/shell/PublicShell";
import { addWatch, type ExistingDeclaration } from "@/lib/app/watchable.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";

type Result = { ok: boolean; checks: Check[]; skipped?: number };
type Check = { id: string; label: string; pass: boolean; fix?: string; action?: string };
type Fields = { items: number; keys: string[]; numericFields: string[]; existing: ExistingDeclaration; origin: string; feedUrl: string };

const READ_WORDS: Record<string, string> = {
  invalid_url: "That isn't a web address.",
  unsafe_url: "It has to be a public https address.",
  not_a_feed: "That file isn't a list of items W3GENT can watch.",
  not_found: "There's nothing at that address (404).",
  too_large: "That feed is larger than 256 KB.",
  redirects: "That address redirects. Give the feed's final address.",
  unreadable: "That address couldn't be read just now.",
  rate_limited: "Too many checks from this network today. Try again tomorrow.",
};
const MAKE_WORDS: Record<string, string> = {
  existing_invalid: "Your site already publishes a w3gent.json that isn't valid. Fix or remove it first; it won't be replaced for you.",
  existing_unavailable: "Your current w3gent.json couldn't be read, so nothing is written over it. Try again.",
  other_site: "Your published w3gent.json is for another site or network address.",
  not_a_read: "Your w3gent.json lists that action as a write. Only a read can be watched.",
  off_origin: "The feed has to be on your site's own address.",
  network_url: "Give your agent network's address, on the same site as the feed.",
  name: "Give your site's name.",
  action_name: "An action name is lowercase letters, numbers and _, such as get_stock.",
  fields: "Pick the item key and 1 to 20 numbers.",
  full: "Your w3gent.json already lists 100 actions, the most it can hold.",
};
const field = "w-full rounded-lg border border-line bg-well px-3 py-2 text-sm text-ink";

const read = async (path: string) => {
  const r = await fetch("/api/public/" + path, { cache: "no-store" }).catch(() => null);
  const data = r ? await r.json().catch(() => null) : null;
  return data ?? { ok: false, reason: "backend_unavailable" };
};
const originOf = (raw: string) => {
  try {
    return new URL(raw.includes("://") ? raw : "https://" + raw).origin;
  } catch {
    return "";
  }
};
const words = (reason: string) => READ_WORDS[reason] ?? reasonSentence(reason);

export default function Watchable() {
  const [site, setSite] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [form, setForm] = useState({ feedUrl: "", name: "", networkUrl: "", actionName: "" });
  const [feed, setFeed] = useState<Fields | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [itemKey, setItemKey] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const test = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setResult(null);
    setTestError(null);
    const data = await read("watchable-check?origin=" + encodeURIComponent(originOf(site)));
    setTesting(false);
    if (data.checks) setResult(data);
    else setTestError(words(String(data.reason)));
  };
  const readFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setReading(true);
    setFeed(null);
    setFeedError(null);
    const data = await read("feed-fields?url=" + encodeURIComponent(form.feedUrl));
    setReading(false);
    if (!data.ok) return setFeedError(words(String(data.reason)));
    setFeed({ ...data, origin: originOf(form.feedUrl), feedUrl: form.feedUrl });
    setItemKey(data.keys[0] ?? "");
    setPicked([]);
  };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (k === "feedUrl") setFeed(null);
  };

  const made = feed && picked.length ? addWatch({ existing: feed.existing, name: form.name, origin: feed.origin, networkUrl: form.networkUrl.trim(), actionName: form.actionName.trim(), feedUrl: feed.feedUrl, itemKey, fields: picked }) : null;
  const text = made?.ok ? JSON.stringify(made.declaration, null, 2) : "";

  return (
    <PublicShell label="Watchable feeds">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Make your site watchable</h1>
        <p className="text-sm text-muted">
          People can then be alerted when a number on your site changes, even with every tab closed. <Link href="/app/docs#watchable" className="underline">The standard</Link>.
        </p>
      </header>

      <section className="ws-panel space-y-3 p-5">
        <h2 className="font-semibold">Test my feed</h2>
        <form onSubmit={test} className="flex flex-wrap gap-2">
          <input aria-label="Your site" required className={field + " min-w-0 flex-1 basis-52"} placeholder="https://your-site.example" value={site} onChange={(e) => setSite(e.target.value)} />
          <button type="submit" className="ws-btn" disabled={testing}>
            {testing ? "Testing…" : "Test"}
          </button>
        </form>
        {testError ? <p role="alert" className="text-sm text-warn">{testError}</p> : null}
        {result ? (
          <div className="space-y-2" data-testid="check-result">
            <p role="status" className="text-sm font-medium">{result.ok ? "W3GENT can watch this site." : "Not watchable yet."}</p>
            {result.skipped ? <p className="text-sm text-muted">Only the first 3 watched actions were tested ({result.skipped} more).</p> : null}
            <ul className="space-y-1.5 text-sm">
              {result.checks.map((c, i) => (
                <li key={i}>
                  <span className={c.pass ? "text-dim" : "text-warn"}>
                    {c.pass ? "Pass" : "Fail"} · {c.label}
                    {c.action ? <span className="font-mono text-xs"> ({c.action})</span> : null}
                  </span>
                  {c.fix ? <span className="block break-words text-muted">{c.fix}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="ws-panel space-y-3 p-5">
        <h2 className="font-semibold">Make w3gent.json</h2>
        <p className="text-sm text-muted">Start with your public feed: a JSON list of items or a JSON Feed, on your own site, open to browsers (CORS *).</p>
        <form onSubmit={readFeed} className="flex flex-wrap gap-2">
          <input aria-label="Feed address" required className={field + " min-w-0 flex-1 basis-52"} placeholder="https://your-site.example/feed.json" value={form.feedUrl} onChange={set("feedUrl")} />
          <button type="submit" className="ws-btn" disabled={reading}>
            {reading ? "Reading…" : "Read feed"}
          </button>
        </form>
        {feedError ? <p role="alert" className="text-sm text-warn">{feedError}</p> : null}
        {feed && !(feed.keys.length && feed.numericFields.length) ? <p className="text-sm text-warn">A watch needs a text field that names each item and at least one number.</p> : null}
        {feed && feed.keys.length && feed.numericFields.length ? (
          <div className="space-y-3">
            <p className="text-xs text-faint">
              {feed.items} items found. {feed.existing.status === "found" ? "You already publish a w3gent.json: the watch is added to it." : "Actions you don't list in w3gent.json stop being reusable elsewhere."}
            </p>
            {feed.existing.status === "none" ? (
              <>
                <input aria-label="Site name" className={field} placeholder="Your site's name" value={form.name} onChange={set("name")} />
                <input aria-label="Agent network address" className={field} placeholder={`${feed.origin}/your_network`} value={form.networkUrl} onChange={set("networkUrl")} />
              </>
            ) : null}
            <input aria-label="Read action name" className={field} placeholder="The read action that returns these numbers, such as get_stock" value={form.actionName} onChange={set("actionName")} />
            <label className="flex items-center gap-2 text-sm">
              <span className="text-dim">Item key</span>
              <select aria-label="Item key" className={field + " !w-auto"} value={itemKey} onChange={(e) => setItemKey(e.target.value)}>
                {feed.keys.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <fieldset className="flex flex-wrap gap-3">
              <legend className="mb-1 text-sm text-dim">Numbers people may watch</legend>
              {feed.numericFields.map((n) => (
                <label key={n} className="flex items-center gap-1.5 font-mono text-xs">
                  <input type="checkbox" checked={picked.includes(n)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, n] : p.filter((x) => x !== n)))} />
                  {n}
                </label>
              ))}
            </fieldset>
            {made && !made.ok ? <p role="alert" className="text-sm text-warn">{MAKE_WORDS[made.reason]}</p> : null}
            {made?.ok ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="min-w-0 flex-1 text-xs text-faint">
                    Publish at /.well-known/w3gent.json, then test above.{made.replaced ? " This replaces that action's old watch block." : ""}
                  </p>
                  <button type="button" className="ws-ghost" onClick={() => void navigator.clipboard.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <pre data-testid="made-file" tabIndex={0} className="max-h-96 overflow-auto rounded-xl border border-line bg-well p-4 font-mono text-[11px] leading-relaxed text-dim">
                  {text}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="ws-panel space-y-2 p-5 text-sm">
        <h2 className="font-semibold">Add the button (optional)</h2>
        <p className="text-muted">
          Host <a className="underline" href="/watch-button.js">watch-button.js</a> on your site and place it next to the item:
        </p>
        <pre className="overflow-auto rounded-xl border border-line bg-well p-4 font-mono text-[11px] text-dim">{`<script src="/watch-button.js" defer></script>
<w3gent-watch item="BAT-1" field="stock" op="gt" value="0">Tell me when it's back</w3gent-watch>`}</pre>
        <p className="text-muted">It opens W3GENT, where the visitor checks and confirms. Your site gets no visitor details.</p>
      </section>
    </PublicShell>
  );
}
