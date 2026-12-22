"use client";
import { useEffect, useRef, useState } from "react";
import type { BridgeClientClass } from "@/lib/agentic/embed-run.js";
import { acceptHello, guessHost, post } from "@/lib/agentic/embed-envelope.js";

type Envelope = { host: string | null; nonce: string | null };

// The host page's snippet says hello; until then the embed announces it is ready (no data). Height
// follows the content. `status` reports an outcome to the host page.
export function useEnvelope(allowed: string[] | "*", helloStatus: string) {
  const framed = typeof window !== "undefined" && window.top !== window;
  const env = useRef<Envelope>({ host: null, nonce: null });
  const root = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<string | null>(null);
  useEffect(() => {
    if (!framed) return;
    const allowLoopback = /^(127\.0\.0\.1|localhost)$/.test(window.location.hostname);
    env.current.host = guessHost(window.location as unknown as { ancestorOrigins?: ArrayLike<string> }, allowed, { allowLoopback });
    setHost(env.current.host);
    const onMessage = (event: MessageEvent) => {
      const h = acceptHello(event, { parent: window.parent, allowed, allowLoopback });
      if (!h) return;
      env.current = { host: h, nonce: event.data.nonce };
      setHost(h);
      post(window.parent, h, "status", event.data.nonce, { status: helloStatus });
      if (root.current) post(window.parent, h, "resize", event.data.nonce, { height: root.current.scrollHeight });
    };
    window.addEventListener("message", onMessage);
    let tries = 0;
    const timer = setInterval(() => {
      if (env.current.nonce || ++tries > 40) return clearInterval(timer);
      post(window.parent, "*", "ready", "");
    }, 250);
    post(window.parent, "*", "ready", "");
    return () => {
      clearInterval(timer);
      window.removeEventListener("message", onMessage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!framed || !root.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const e = env.current;
      if (e.host && e.nonce && root.current) post(window.parent, e.host, "resize", e.nonce, { height: root.current.scrollHeight + 2 });
    });
    ro.observe(root.current);
    return () => ro.disconnect();
  }, [framed]);
  const status = (s: string) => {
    const e = env.current;
    if (framed && e.host && e.nonce) post(window.parent, e.host, "status", e.nonce, { status: s });
  };
  return { framed, env, root, host, status };
}

// The runtime's bridge client, loaded up front so a site's window opens inside the click.
export function useBridgeClient(active: boolean, onError: (message: string) => void) {
  const [Client, setClient] = useState<BridgeClientClass | null>(null);
  useEffect(() => {
    if (!active) return;
    void (async () => {
      try {
        const mod = await import(/* webpackIgnore: true */ "/runtime/action-transport.js" as string);
        mod.setActionWindowPrompt(({ url }: { url: string }) => {
          const popup = window.open(url, "_blank", "popup,width=700,height=650");
          return popup ? Promise.resolve(popup) : Promise.reject(new Error("Allow pop-ups for this page, then try again."));
        });
        setClient(() => mod.ActionBridgeClient as BridgeClientClass);
      } catch {
        onError("This embed couldn't load its runtime.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return Client;
}
