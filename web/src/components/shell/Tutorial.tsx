"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { homePath } from "@/lib/app/routes.js";
import { useAsk } from "@/components/shell/AskPanel";

const KEY = "w3gent-tour";
export const TOUR_EVENT = "w3gent:tour";

// Each step rings the thing it talks about, when that thing is on screen. Nothing is blocked.
const STEPS = [
  { targets: ['nav a[href="/app/waits"]'], title: "Wait for something", body: "Pick what you are waiting for. W3GENT keeps checking, even with this tab closed." },
  { targets: ['nav a[href="/app/discover"]', 'nav button[aria-expanded]'], title: "Find agentic sites", body: "Discover sites (under More on a phone), add one by its address, then Compare them." },
  { targets: ['button[aria-label^="My sites"]', 'a[href="/app/add-site"]'], title: "Your sites", body: "Add your site to see who waits for it and who calls it. You switch between sites under My sites." },
  { targets: ['button[aria-label="Ask agent"]'], title: "Ask the agent", body: "Say what you want in plain words. Nothing changes without your yes." },
  { targets: ['nav a[href="/app/inbox"]'], title: "Alerts and proof", body: "Alerts arrive in your Inbox. What you reserve or book is kept in Receipts." },
];

export default function Tutorial() {
  const [step, setStep] = useState<number | null>(null);
  const path = homePath(usePathname());
  const card = useRef<HTMLDivElement>(null);
  const ask = useAsk();
  const open = step !== null;

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setStep(0);
    } catch {}
    const again = () => setStep(0);
    window.addEventListener(TOUR_EVENT, again);
    return () => window.removeEventListener(TOUR_EVENT, again);
  }, []);

  useEffect(() => {
    if (step === null) return;
    const el = STEPS[step].targets.flatMap((t) => [...document.querySelectorAll<HTMLElement>(t)]).find((e) => e.getClientRects().length > 0);
    el?.setAttribute("data-tour-on", "");
    return () => el?.removeAttribute("data-tour-on");
  }, [step, path]);

  // The card takes the keyboard when it opens, and pages get room to scroll out from under it.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    card.current?.focus();
    document.body.setAttribute("data-tour-open", "");
    return () => {
      document.body.removeAttribute("data-tour-open");
      before?.focus?.();
    };
  }, [open]);

  // It steps aside while Ask agent is open, so nothing sits over the chat or takes its keyboard.
  if (step === null || ask.isOpen) return null;
  const finish = () => {
    setStep(null);
    try {
      localStorage.setItem(KEY, "done");
    } catch {}
  };
  const last = step === STEPS.length - 1;
  return (
    <div
      ref={card}
      tabIndex={-1}
      role="dialog"
      aria-label="Tutorial"
      onKeyDown={(e) => e.key === "Escape" && finish()}
      className="ws-panel fixed right-3 bottom-24 left-3 z-[38] p-4 shadow-[0_24px_60px_rgba(0,0,0,.6)] tab:right-5 tab:bottom-5 tab:left-auto tab:w-[340px]">
      <p className="text-xs text-faint">
        {step + 1} of {STEPS.length}
      </p>
      <div aria-live="polite">
        <p className="mt-1 text-[15px] font-semibold text-ink">{STEPS[step].title}</p>
        <p className="mt-1 text-[13px] text-dim">{STEPS[step].body}</p>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="button" onClick={finish} className="mr-auto text-[13px] text-faint underline-offset-4 hover:text-ink hover:underline">
          Skip tutorial
        </button>
        {step ? (
          <button type="button" onClick={() => setStep(step - 1)} className="ws-ghost">
            Back
          </button>
        ) : null}
        <button type="button" onClick={() => (last ? finish() : setStep(step + 1))} className="ws-btn">
          {last ? "Done" : "Next"}
        </button>
      </div>
    </div>
  );
}
