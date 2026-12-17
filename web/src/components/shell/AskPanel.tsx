"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import AgentPanel from "@/components/app/AgentPanel";
import { apiJson } from "@/components/app/reuse";
import { IconClose } from "@/components/shell/icons";
import ChatCanAsk from "@/components/shell/ChatCanAsk";

type Ask = { open: (question?: string) => void; close: () => void; isOpen: boolean };
const AskContext = createContext<Ask | null>(null);
export const useAsk = () => {
  const v = useContext(AskContext);
  if (!v) throw new Error("useAsk outside the app shell");
  return v;
};

// Puts a question into the runtime's chat box without sending it: the person still presses Send.
// The runtime may still be starting when the panel opens, so this waits for its box (up to 10 s).
function prefillChat(question: string, tries = 50) {
  const box = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
    '#w3gent-agent [data-ns-slot="chat"] #ns-input, #w3gent-agent [data-ns-slot="chat"] textarea, #w3gent-agent [data-ns-slot="chat"] input:not([type]), #w3gent-agent [data-ns-slot="chat"] input[type="text"]',
  );
  if (!box || box.disabled) {
    if (tries > 0) setTimeout(() => prefillChat(question, tries - 1), 200);
    return;
  }
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")?.set;
  setter?.call(box, question);
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
}

// W3GENT's own agent, one click away on every page. The runtime is mounted once, here, and only
// hidden when the panel closes, so it boots once and keeps the conversation across pages.
export function AskProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const open = useCallback((question?: string) => {
    opener.current = document.activeElement as HTMLElement | null;
    setOpen(true);
    requestAnimationFrame(() => {
      if (question) prefillChat(question);
      else panel.current?.querySelector<HTMLElement>("[data-ask-close]")?.focus();
    });
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => opener.current?.focus?.());
  }, []);
  // A booking or reservation made in the chat is kept in Receipts, with the shop's own check link.
  useEffect(() => {
    const keep = (e: Event) => {
      const { origin, action, result } = (e as CustomEvent).detail ?? {};
      if (!result?.reference || !result?.verifyUrl) return;
      // apiJson makes the workspace if needed and retries.
      void apiJson("/api/action-attempts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat: true, origin, action, status: "confirmed", providerReference: String(result.reference), summary: String(result.summary ?? "").slice(0, 200), verifyUrl: String(result.verifyUrl) }),
      });
    };
    window.addEventListener("w3gent:receipt", keep);
    return () => window.removeEventListener("w3gent:receipt", keep);
  }, []);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      // Escape on a dialog over the chat (Review actions, a partner's consent card) answers that
      // dialog only; the chat stays open for the next message.
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]")) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  return (
    <AskContext.Provider value={{ open, close, isOpen }}>
      {children}
      <div hidden={!isOpen} className="fixed inset-0 z-40 bg-black/50 tab:bg-black/30" onClick={close} aria-hidden="true" />
      <div
        ref={panel}
        id="ask-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Ask agent"
        hidden={!isOpen}
        inert={!isOpen}
        data-testid="ask-panel"
        className="ws-panel ws-slide fixed inset-0 z-50 flex flex-col rounded-none tab:inset-auto tab:top-4 tab:right-4 tab:bottom-4 tab:w-[400px] tab:rounded-[22px]"
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <img src="/brand/icon-colour-on-dark.svg" alt="" className="h-6 w-9 shrink-0" />
          <span className="min-w-0 flex-1">
            <b className="block text-sm font-semibold">Ask agent</b>
            <span className="text-xs text-faint">Its agents run in your browser</span>
          </span>
          <button type="button" onClick={() => panel.current?.querySelector<HTMLElement>("#ns-newchat")?.click()} className="u-b" data-v="ghost" data-size="sm" title="Start a new conversation">
            New chat
          </button>
          <button type="button" data-ask-close onClick={close} aria-label="Close" className="ws-ghost size-9 p-0">
            <IconClose size={16} />
          </button>
        </div>
        <ChatCanAsk onAdd={close} />
        <div className="min-h-0 flex-1">
          <AgentPanel embedded />
        </div>
      </div>
    </AskContext.Provider>
  );
}
