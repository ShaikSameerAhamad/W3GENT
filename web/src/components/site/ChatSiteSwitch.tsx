"use client";
import { useEffect, useState } from "react";
import { useSite } from "@/components/site/SiteProvider";
import { siteDisplayName } from "@/lib/app/site-name.js";
import { chatSites, setChatSite, MAX_CHAT_SITES } from "@/lib/app/chat-sites.js";

// VoltParts and Mendwell are always in the chat.
const BUILT_IN = ["https://voltparts-agentic.vercel.app", "https://mendwell-agentic.vercel.app"];
export const CHAT_SITES_CHANGED = "w3gent:chat-sites";

// "Use in chat": the chat's network specialist may ask this site, after the person allows each call.
// Kept in this browser only. Shown for any site in the workspace (it is there only if its import worked).
export default function ChatSiteSwitch() {
  const { detail } = useSite();
  const site = detail && typeof detail === "object" ? detail.site : null;
  const url = site?.networkUrl ?? "";
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    setOn(!!url && chatSites().some((s) => s.url === url));
    setNote("");
  }, [url]);
  if (!site || !url) return null;
  if (BUILT_IN.includes(site.origin)) return <p className="ws-panel p-5 text-sm text-dim">The chat already uses this site.</p>;
  const toggle = () => {
    const r = setChatSite({ name: siteDisplayName(site).slice(0, 60), url }, !on);
    if (!r.ok) return setNote(r.reason === "full" ? `The chat can use ${MAX_CHAT_SITES} sites. Turn one off first.` : "This site's address can't be used in the chat.");
    setOn(!on);
    setNote("");
    window.dispatchEvent(new Event(CHAT_SITES_CHANGED));
  };
  return (
    <div className="ws-panel flex flex-col gap-1 p-5">
      <label className="flex items-center gap-3 text-sm font-semibold">
        <input type="checkbox" role="switch" checked={on} onChange={toggle} aria-describedby="chat-site-help" />
        Use in chat
      </label>
      <p id="chat-site-help" className="text-sm text-dim">The chat may ask this site. You approve each time.</p>
      {note && (
        <p role="alert" className="text-sm text-warn">
          {note}
        </p>
      )}
    </div>
  );
}
