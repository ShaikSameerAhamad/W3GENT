"use client";
import { createContext, useContext, useEffect, useState } from "react";

type Install = { canInstall: boolean; iosHint: boolean; install: () => Promise<void> };
type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
const InstallContext = createContext<Install>({ canInstall: false, iosHint: false, install: async () => {} });
export const useInstall = () => useContext(InstallContext);

// Registers the service worker on every /app page (so the offline page works) and offers
// installing W3GENT: Chrome's prompt once it's offered, the iPhone's Share step on iOS Safari,
// nothing when already installed.
export default function InstallSupport({ children }: { children: React.ReactNode }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => null);
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
    setIosHint(ios);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice.catch(() => null);
    setPrompt(null);
  };
  return <InstallContext.Provider value={{ canInstall: Boolean(prompt), iosHint, install }}>{children}</InstallContext.Provider>;
}

// The install offer, in the copy D1 fixes; nothing when there is nothing to offer.
export function InstallOffer({ className = "" }: { className?: string }) {
  const { canInstall, iosHint, install } = useInstall();
  if (canInstall)
    return (
      <button type="button" className={`ws-ghost ${className}`} onClick={() => void install()} data-testid="install">
        Install W3GENT
      </button>
    );
  if (iosHint) return <p className={`text-xs leading-relaxed text-dim ${className}`}>On iPhone or iPad: Share, then Add to Home Screen. Alerts need it installed there.</p>;
  return null;
}
