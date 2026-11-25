"use client";
import { useMemo, useState } from "react";
import { formFields, collectArgs } from "@/lib/agentic/schema-form.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson, effectLabel, type Capability, type Share } from "@/components/app/reuse";

const post = (path: string, body: unknown = {}) => apiJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

// Create a share of one capability: where it may be embedded and which inputs it starts with.
export function ShareComposer({ cap, onPublished }: { cap: Capability; onPublished: (s: Share) => void }) {
  const anyAllowed = cap.reuse === "read" && cap.embedOrigins === "*";
  const form = useMemo(() => formFields(cap.inputSchema), [cap.inputSchema]);
  const [any, setAny] = useState(anyAllowed);
  const [hosts, setHosts] = useState(Array.isArray(cap.embedOrigins) ? cap.embedOrigins.join("\n") : "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<{ embedOrigins: string[] | "*"; args: Record<string, unknown> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (cap.reuse === "none") return null;
  if (!form.ok) return <p className="text-xs text-muted">This capability needs inputs W3GENT can&apos;t show yet, so it can&apos;t be shared.</p>;
  // Inputs that would carry personal details are never preset: the viewer types them at the provider.
  const fields = form.fields.filter((f) => !/key|token|secret|password|auth|cookie|email|phone|proof|name/i.test(f.name) && f.name !== "requested_from");

  const review = () => {
    setError(null);
    const got = collectArgs(
      fields.map((f) => ({ ...f, required: false })),
      values,
    );
    if (!got.ok) return setErrors(got.errors);
    setErrors({});
    const list = hosts
      .split(/\s+/)
      .map((h) => h.trim().replace(/\/$/, ""))
      .filter(Boolean);
    setConfirming({ embedOrigins: any ? "*" : list, args: got.args });
  };

  const publish = async () => {
    if (!confirming) return;
    setBusy(true);
    const r = await post(`/api/capabilities/${cap.id}/shares`, confirming);
    setBusy(false);
    setConfirming(null);
    if (!r.ok) return setError(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    onPublished(r.data!.share as Share);
  };

  return (
    <div className="space-y-3 rounded-md border border-divider p-3">
      <h4 className="text-sm font-semibold">Create a share</h4>
      {anyAllowed ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={any} onChange={(e) => setAny(e.target.checked)} /> Any site may embed it
        </label>
      ) : null}
      {!any ? (
        <label className="block space-y-1 text-sm">
          <span>Sites that may embed it (one per line, like https://example.com)</span>
          <textarea value={hosts} onChange={(e) => setHosts(e.target.value)} rows={2} className="w-full rounded-md border border-divider bg-charcoal px-3 py-2 font-mono text-xs" />
          <span className="block text-xs text-muted">Leave empty for a full-page link only.{cap.reuse === "write" ? " Writes need at least one site the provider lists." : ""}</span>
        </label>
      ) : null}
      {fields.length ? (
        <fieldset className="space-y-2">
          <legend className="text-sm">Preset inputs (optional; viewers can change them)</legend>
          {fields.map((f) => (
            <label key={f.name} className="block text-xs">
              <span className="font-mono">{f.name}</span>
              {f.description ? <span className="text-muted"> · {f.description}</span> : null}
              <input value={values[f.name] ?? ""} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} className="mt-1 w-full rounded-md border border-divider bg-charcoal px-3 py-1.5" />
              {errors[f.name] ? <span className="block text-vermilion">{errors[f.name]}</span> : null}
            </label>
          ))}
        </fieldset>
      ) : null}
      <button type="button" onClick={review} className="rounded-md bg-vermilion px-3 py-1.5 text-sm font-medium text-charcoal">
        Publish share
      </button>
      {error ? (
        <p role="alert" className="text-sm text-vermilion">
          {error}
        </p>
      ) : null}
      {confirming ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="share-confirm" className="w-full max-w-md space-y-3 rounded-xl border border-divider bg-surface p-5 text-sm">
            <h2 id="share-confirm" className="text-base font-semibold">
              Publish this share?
            </h2>
            <p>
              Anyone with the link can use <span className="font-mono">{cap.actionName}</span> ({effectLabel(cap.effect)}) from {cap.providerName}
              {confirming.embedOrigins === "*" ? ", embedded on any site" : confirming.embedOrigins.length ? ", embedded on " + confirming.embedOrigins.join(", ") : ", as a full-page link"}.
              {cap.effect !== "read" ? ` Each write still opens ${cap.providerName}'s own window to confirm.` : ""}
            </p>
            <p className="text-muted">You can pause or revoke it at any time. The provider can withdraw it by editing its declaration.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirming(null)} className="rounded-md border border-divider px-3 py-2">
                Cancel
              </button>
              <button type="button" disabled={busy} onClick={() => void publish()} className="rounded-md bg-vermilion px-3 py-2 font-medium text-charcoal disabled:opacity-50">
                Publish
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// One share: its link and embed code, counts, preview and controls.
export function ShareCard({ share, onChanged, preview = true }: { share: Share; onChanged: (s: Share) => void; preview?: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "https://w3gent.vercel.app";
  const link = share.token ? `${origin}/embed/${share.token}` : null;
  const title = `${share.provider.name} on W3GENT`;
  const iframe = link
    ? `<iframe src="${link}" title="${title}" referrerpolicy="origin" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:320px;border:0"></iframe>`
    : "";
  const snippet = share.token ? `<div data-w3gent-embed="${share.token}" data-w3gent-title="${share.provider.name}"></div>\n<script src="${origin}/embed.js" async></script>` : "";
  const selfAllowed = share.embedOrigins === "*" || share.embedOrigins.includes(origin);

  const act = async (verb: "pause" | "resume" | "revoke") => {
    setError(null);
    const r = await post(`/api/shares/${share.id}/${verb}`);
    if (!r.ok) return setError(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    onChanged(r.data!.share as Share);
  };
  const c = share.counts;
  return (
    <div data-testid="share-card" data-share-id={share.id} className="space-y-2 rounded-md border border-divider p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="font-mono">{share.actionName}</span> · {share.provider.name}
        </span>
        <span data-testid="share-status" className={share.status === "active" ? "font-medium text-vermilion" : "text-muted"}>
          {share.status === "active" ? "Active" : share.status === "paused" ? (share.pausedBy === "site_owner" ? "Paused by the site's owner" : "Paused") : "Revoked"}
        </span>
      </div>
      <p className="text-xs text-muted">Embeddable on: {share.embedOrigins === "*" ? "any site" : share.embedOrigins.length ? share.embedOrigins.join(", ") : "nowhere (full-page link only)"}</p>
      {link && share.status !== "revoked" ? (
        <>
          <label className="block text-xs">
            Link
            <input readOnly value={link} aria-label="Share link" className="mt-1 w-full rounded-md border border-divider bg-charcoal px-2 py-1 font-mono" onFocus={(e) => e.currentTarget.select()} />
          </label>
          <details className="text-xs">
            <summary className="cursor-pointer">Embed code</summary>
            <p className="mt-2 text-muted">With the snippet (recommended: height and status follow the embed):</p>
            <textarea readOnly value={snippet} aria-label="Snippet code" rows={2} className="w-full rounded-md border border-divider bg-charcoal p-2 font-mono" />
            <p className="mt-2 text-muted">Or a plain iframe:</p>
            <textarea readOnly value={iframe} aria-label="Iframe code" rows={3} className="w-full rounded-md border border-divider bg-charcoal p-2 font-mono" />
          </details>
        </>
      ) : null}
      <p className="text-xs text-muted">
        Opened {c.opened} · write windows {c.writeOpened} · confirmed {c.confirmed} · cancelled {c.cancelled} · unknown {c.unknown} <span>(reported by viewers&apos; browsers)</span>
      </p>
      {share.status !== "revoked" ? (
        <div className="flex flex-wrap gap-2">
          {share.status === "active" ? (
            <button type="button" onClick={() => void act("pause")} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
              Pause
            </button>
          ) : (
            <button type="button" onClick={() => void act("resume")} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
              Resume
            </button>
          )}
          {confirmRevoke ? (
            <>
              <span className="self-center text-xs">Revoke for good? The link stops working everywhere.</span>
              <button type="button" onClick={() => void act("revoke")} className="rounded-md bg-vermilion px-3 py-1 font-medium text-charcoal">
                Revoke
              </button>
              <button type="button" onClick={() => setConfirmRevoke(false)} className="rounded-md border border-divider px-3 py-1">
                Keep it
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmRevoke(true)} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
              Revoke…
            </button>
          )}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-vermilion">
          {error}
        </p>
      ) : null}
      {preview && link && share.status === "active" ? (
        selfAllowed ? (
          <details>
            <summary className="cursor-pointer text-xs">Preview</summary>
            <iframe
              src={link}
              title={title}
              referrerPolicy="origin"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              className="mt-2 h-72 w-full rounded-md border border-divider"
            />
          </details>
        ) : (
          <p className="text-xs text-muted">The provider doesn&apos;t allow framing on W3GENT itself, so there&apos;s no preview here: open the link.</p>
        )
      ) : null}
    </div>
  );
}
