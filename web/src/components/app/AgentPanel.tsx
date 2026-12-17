"use client";
import { useEffect, useRef, useState } from "react";

type Tab = "chat" | "agents" | "settings";

// Mounts Cognizant's pinned browser runtime (served from /runtime) into fixed slots.
// React renders the slots once and never touches what the runtime puts inside them.
export default function AgentPanel({ embedded = false }: { embedded?: boolean }) {
  const started = useRef(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const runtime = await import(/* webpackIgnore: true */ "/runtime/index.js" as string);
        await runtime.boot("#w3gent-agent", {
          originUrl: location.origin + "/",
          sandboxWorkerUrl: location.origin + "/runtime/sandbox-worker.js",
        });
      } catch (error) {
        console.error("W3GENT agent runtime failed", error);
        setFailed(true);
      }
    })();
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: "chat", label: "Chat" },
    { id: "agents", label: "Agent activity" },
    { id: "settings", label: "AI model settings" },
  ];

  return (
    <section aria-label="W3GENT agent" className={embedded ? "flex h-full min-h-0 flex-col" : "flex h-full min-h-[560px] flex-col rounded-xl border border-divider bg-surface"}>
      <header hidden={embedded} className="flex items-center justify-between border-b border-divider px-4 py-3">
        <strong className="text-sm">W3GENT agent</strong>
        <span className="font-mono text-xs text-muted">runs in your browser</span>
      </header>
      {failed ? (
        <p role="alert" className="p-4 text-sm text-muted">
          W3GENT&apos;s agent couldn&apos;t start. The rest of the app still works.
        </p>
      ) : null}
      <div role="tablist" aria-label="Agent panel" className="flex gap-1 px-3 pt-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            id={`agent-tab-${t.id}`}
            aria-controls={`agent-part-${t.id}`}
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-vermilion ${
              tab === t.id ? "bg-charcoal text-ivory" : "text-muted hover:text-ivory"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        id="w3gent-agent"
        className="agent-root min-h-0 flex-1 p-3"
        style={
          {
            "--ns-bg": "#151920",
            "--ns-fg": "#fff5e4",
            "--ns-accent": "#e94a23",
            "--ns-primary": "#e94a23",
            "--ns-border": "#30343c",
            // Dark surfaces for the runtime's own bubbles and panels, so its text stays readable.
            "--ns-msgbg": "#0a0d11",
            "--ns-panelbg": "#0a0d11",
            "--ns-muted": "#9fa3ab",
            "--ns-user-bg": "#e94a23",
            "--ns-user-fg": "#0a0d11",
            "--ns-font": "var(--font-geist), system-ui, sans-serif",
          } as React.CSSProperties
        }
      >
        <div data-ns-slot="header" hidden />
        <div data-ns-slot="chat" id="agent-part-chat" role="tabpanel" aria-labelledby="agent-tab-chat" hidden={tab !== "chat"} className="h-full" />
        <div data-ns-slot="agents" id="agent-part-agents" role="tabpanel" aria-labelledby="agent-tab-agents" hidden={tab !== "agents"} className="h-full overflow-auto" />
        <div data-ns-slot="settings" id="agent-part-settings" role="tabpanel" aria-labelledby="agent-tab-settings" hidden={tab !== "settings"} className="h-full overflow-auto text-xs" />
      </div>
    </section>
  );
}
