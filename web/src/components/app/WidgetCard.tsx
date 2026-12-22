"use client";
import { useState } from "react";
import { embedCode } from "@/lib/agentic/embed-code.js";
import { reasonSentence } from "@/lib/agentic/reasons.js";
import { apiJson, type Widget } from "@/components/app/reuse";

const post = (path: string) => apiJson(path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="rounded-md border border-divider px-3 py-1.5 text-sm hover:border-vermilion"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

// Copy link, Copy embed code, Open: the three things a maker does with a widget.
export function WidgetLinks({ widget }: { widget: Widget }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const code = embedCode({ token: widget.token, providerName: widget.title }, origin);
  return (
    <div className="space-y-2">
      <input readOnly value={code.link} aria-label="Widget link" className="w-full rounded-md border border-divider bg-charcoal px-2 py-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2">
        <CopyButton text={code.link} label="Copy link" />
        <CopyButton text={code.snippet} label="Copy embed code" />
        <a href={code.link} target="_blank" rel="noopener noreferrer" className="rounded-md border border-divider px-3 py-1.5 text-sm hover:border-vermilion">
          Open
        </a>
      </div>
    </div>
  );
}

export default function WidgetCard({ widget, onChanged }: { widget: Widget; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const act = async (verb: "pause" | "resume" | "revoke") => {
    setError(null);
    const r = await post(`/api/widgets/${widget.id}/${verb}`);
    if (!r.ok) return setError(reasonSentence(String(r.data?.reason || "backend_unavailable")));
    setConfirm(false);
    onChanged();
  };
  const c = widget.counts;
  return (
    <div data-testid="widget-card" className="space-y-2 rounded-md border border-divider p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{widget.title}</span>
        <span data-testid="widget-status" className={widget.status === "active" ? "text-good" : "text-muted"}>
          {widget.status === "active" ? "Live" : widget.status === "paused" ? "Paused" : "Turned off"}
        </span>
      </div>
      <p className="text-xs text-dim">
        {widget.parts.map((p) => p.provider.name).join(" + ")} · opened {c.opened} · booking windows {c.bookOpened} · confirmed {c.confirmed} · alerts started {c.alertsStarted}
      </p>
      {widget.status !== "revoked" ? <WidgetLinks widget={widget} /> : null}
      {widget.status !== "revoked" ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void act(widget.status === "active" ? "pause" : "resume")} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
            {widget.status === "active" ? "Pause" : "Resume"}
          </button>
          {confirm ? (
            <>
              <span className="text-xs">Turn it off for good? The link and embeds stop working.</span>
              <button type="button" onClick={() => void act("revoke")} className="rounded-md bg-vermilion px-3 py-1 font-medium text-charcoal">
                Turn off
              </button>
              <button type="button" onClick={() => setConfirm(false)} className="rounded-md border border-divider px-3 py-1">
                Keep it
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="rounded-md border border-divider px-3 py-1 hover:border-vermilion">
              Turn off…
            </button>
          )}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-vermilion">
          {error}
        </p>
      ) : null}
    </div>
  );
}
