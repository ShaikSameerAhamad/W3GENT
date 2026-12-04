"use client";
import { useEffect, useRef } from "react";

// What makes W3GENT an open agentic website, one click from every page. A native popover:
// Esc and a click outside close it.
const FILES = [
  { href: "/agent-manifest.json", name: "Agent manifest", note: "agent-manifest.json" },
  { href: "/w3gent.network.json", name: "Agent network", note: "The agents and what they can do" },
  { href: "/runtime/index.js", name: "Browser runtime", note: "Runs the network in your browser" },
  { href: "/links.json", name: "Partner links", note: "links.json" },
  { href: "/.well-known/agent-card.json", name: "For other agents", note: "A2A card · MCP at /mcp" },
  { href: "/app/docs", name: "How it works", note: "Docs and safety rules" },
  { href: "https://github.com/ShaikSameerAhamad/W3GENT", name: "Source code", note: "Apache-2.0" },
];

export default function AgentFiles() {
  const menu = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.matches(":popover-open") && menu.current.hidePopover();
  // A popover sits above everything, so it must step aside for the search palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button type="button" popoverTarget="agent-files" data-popover-only className="hidden h-10 items-center rounded-xl border border-line px-3 text-[13px] text-dim hover:text-ink tab:flex">
        Agent files
      </button>
      <div ref={menu} id="agent-files" data-popover-only data-testid="agent-files" popover="auto" className="ws-panel fixed top-16 right-3 left-auto m-0 w-[280px] p-1.5 text-ink shadow-[0_24px_60px_rgba(0,0,0,.6)]">
        {FILES.map((f) => (
          <a key={f.href} href={f.href} target="_blank" rel="noopener" onClick={close} className="block rounded-[11px] px-2.5 py-2 hover:bg-white/[0.05]">
            <span className="block text-sm font-medium">{f.name}</span>
            <span className="block text-xs text-faint">{f.note}</span>
          </a>
        ))}
      </div>
    </>
  );
}
